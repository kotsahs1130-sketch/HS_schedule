import * as XLSX from 'xlsx';
import {
  Cohort,
  CourseCategory,
  ROOMS,
  Team,
  WorkspaceState,
} from '../types/schedule';
import {
  addDays,
  formatDateISO,
  generateId,
  getDayOfWeek,
  getMonthWeeks,
  getWeekdayName,
  isDateInRange,
  isWeekendDate,
} from './dateUtils';
import { assignRoomsAutomatically, analyzeSchedule } from '../engine/scheduler';
import { getActiveMembers, resolveMemberShortName } from '../data/default2027';
import {
  formatCohortDayLabel,
  formatShortLeaveTag,
} from '../components/CompactMonthSheet';
import { PeriodProgressSummary } from './periodStats';

const KNOWN_CATEGORY_MAP: Array<[RegExp, CourseCategory]> = [
  [/^버신\s*10/i, '버신10'],
  [/^버신\s*5/i, '버신5'],
  [/^버신/i, '버신10'],
  [/^택양|양수/i, '택양'],
  [/^택경/i, '택경'],
  [/^버심/i, '버심'],
  [/^법정|의무|버법|택법|화법/i, '법정'],
  [/^버기/i, '버기'],
  [/^일기/i, '일기'],
  [/^화기/i, '화기'],
  [/^에코|에합|에승|에화/i, '에코'],
];

function normalizeCategory(raw: string): CourseCategory | null {
  const s = raw.trim();
  if (!s) return null;
  for (const [regex, cat] of KNOWN_CATEGORY_MAP) {
    if (regex.test(s)) return cat;
  }
  return '기타';
}

interface RawDayCell {
  date: string;
  slotOffset: number; // row offset below date header row (1..8)
  category: CourseCategory;
  label: string;
  trainees: number;
  used: boolean;
}

export interface ParsedExcelResult {
  year: number;
  cohorts: Cohort[];
  holidays: Record<string, string>;
  monthCount: number;
  rawEntryCount: number;
}

/**
 * Parses a 화성체험센터 annual schedule Excel (.xlsx) with sheets "1월" ~ "12월"
 * into structured Cohort blocks + holidays.
 */
export async function parseAnnualPlanExcel(file: File): Promise<ParsedExcelResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  let detectedYear = 2027;
  const holidays: Record<string, string> = {};
  const rawEntries: RawDayCell[] = [];
  let monthCount = 0;

  // Detect year from first matching month sheet A1 cell (e.g. "27년 1월 일정계획")
  for (let m = 1; m <= 12; m++) {
    const ws = wb.Sheets[`${m}월`];
    if (!ws) continue;
    const a1 = String(ws['A1']?.v ?? '');
    const mYear = a1.match(/(\d{2,4})\s*년/);
    if (mYear) {
      const yNum = Number(mYear[1]);
      detectedYear = yNum < 100 ? 2000 + yNum : yNum;
      break;
    }
  }

  // Day columns: Sun=0(A), Mon=3(D), Tue=6(G), Wed=9(J), Thu=12(M), Fri=15(P), Sat=18(S)
  const dayColStarts = [0, 3, 6, 9, 12, 15, 18];

  for (let month = 1; month <= 12; month++) {
    const ws = wb.Sheets[`${month}월`];
    if (!ws || !ws['!ref']) continue;
    monthCount++;

    const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, {
      header: 1,
      defval: '',
      raw: true,
    });

    // Find rows that contain day headers like "1일", "15일", "22일 "
    const headerRowIndices: number[] = [];
    for (let r = 3; r < Math.min(rows.length, 52); r++) {
      const row = rows[r] ?? [];
      let dayHits = 0;
      for (const cStart of dayColStarts) {
        const val = String(row[cStart] ?? '').trim();
        if (/^\d{1,2}\s*일$/.test(val)) dayHits++;
      }
      if (dayHits >= 1) {
        headerRowIndices.push(r);
      }
    }

    for (let hIdx = 0; hIdx < headerRowIndices.length; hIdx++) {
      const rHeader = headerRowIndices[hIdx];
      const nextBoundary = headerRowIndices[hIdx + 1] ?? Math.min(rHeader + 9, rows.length);
      const headerRow = rows[rHeader] ?? [];

      for (const cStart of dayColStarts) {
        const dayText = String(headerRow[cStart] ?? '').trim();
        const match = dayText.match(/^(\d{1,2})\s*일$/);
        if (!match) continue;
        const dayNum = Number(match[1]);
        if (dayNum < 1 || dayNum > 31) continue;

        const dateStr = formatDateISO(detectedYear, month, dayNum);

        // Holiday/note text next to day number
        const holidayNote = String(headerRow[cStart + 1] ?? '').trim();
        if (holidayNote && !/^\d+$/.test(holidayNote)) {
          holidays[dateStr] = holidayNote;
        }

        // Scan course rows under this day header
        for (let r = rHeader + 1; r < Math.min(nextBoundary, rHeader + 9); r++) {
          const row = rows[r] ?? [];
          const rawCat = String(row[cStart] ?? '').trim();
          if (!rawCat || rawCat === '계' || rawCat === '계획' || rawCat === '차이') continue;

          const category = normalizeCategory(rawCat);
          if (!category) continue;

          const label = String(row[cStart + 1] ?? '').trim();
          const rawTrainees = row[cStart + 2];
          const trainees =
            typeof rawTrainees === 'number'
              ? Math.round(rawTrainees)
              : Number(String(rawTrainees ?? '').replace(/[^\d]/g, '')) || 0;

          rawEntries.push({
            date: dateStr,
            slotOffset: r - rHeader,
            category,
            label,
            trainees,
            used: false,
          });
        }
      }
    }
  }

  // Group raw daily entries into multi-day Cohorts
  rawEntries.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.slotOffset - b.slotOffset;
  });

  const cohorts: Cohort[] = [];
  let taxiSeq = 1;
  let takgyeongSeq = 1;

  const findNextWorkingDay = (dateStr: string, allowWeekend = false): string => {
    let next = addDays(dateStr, 1);
    if (!allowWeekend) {
      while (isWeekendDate(next)) next = addDays(next, 1);
    }
    return next;
  };

  const getTargetDuration = (cat: CourseCategory): number => {
    if (cat === '버신10') return 10;
    if (cat === '버신5' || cat === '택양') return 5;
    if (cat === '택경' || cat === '버심') return 2;
    return 1;
  };

  for (const entry of rawEntries) {
    if (entry.used) continue;
    entry.used = true;

    const targetDays = getTargetDuration(entry.category);
    const isWknd = isWeekendDate(entry.date);
    const dates = [entry.date];
    let label = entry.label;
    let trainees = entry.trainees;

    if (targetDays > 1) {
      let curDate = entry.date;
      for (let step = 1; step < targetDays; step++) {
        // Look ahead 1..3 working days (in case a single holiday skips a weekday inside a cohort)
        let candidate: RawDayCell | undefined;
        let probe = curDate;
        for (let skip = 0; skip < 3; skip++) {
          probe = findNextWorkingDay(probe, isWknd);
          const sameDayCandidates = rawEntries.filter(
            (e) =>
              !e.used &&
              e.date === probe &&
              e.category === entry.category &&
              (e.trainees === trainees || e.trainees === 0 || trainees === 0),
          );

          if (sameDayCandidates.length === 0) {
            // Only skip if probe is a known holiday
            if (holidays[probe]) continue;
            break;
          }

          // Match priority:
          // 1) Exact same non-empty label (e.g. "고용 1기" across weeks)
          // 2) Same slotOffset with empty label (continuation cells in Excel)
          // 3) Empty label (for cross-week 택양 where row index shifts slightly)
          candidate =
            (label
              ? sameDayCandidates.find((e) => e.label === label)
              : undefined) ??
            sameDayCandidates.find((e) => e.slotOffset === entry.slotOffset && (!e.label || e.label === label)) ??
            sameDayCandidates.find((e) => !e.label) ??
            sameDayCandidates[0];

          if (candidate) break;
        }

        if (!candidate) break;
        candidate.used = true;
        dates.push(candidate.date);
        if (!label && candidate.label) label = candidate.label;
        if (!trainees && candidate.trainees) trainees = candidate.trainees;
        curDate = candidate.date;
      }
    }

    if (!label) {
      if (entry.category === '택양') label = `${taxiSeq++}기`;
      else if (entry.category === '택경') label = isWknd ? `주말 ${takgyeongSeq++}반` : `평일 ${takgyeongSeq++}기`;
      else label = entry.category;
    }

    cohorts.push({
      id: generateId('imp'),
      category: entry.category,
      label,
      dates,
      trainees,
      room: '3강의실',
      isMergedTaxi: false,
      isWeekend: dates.some(isWeekendDate),
      teamId: null,
      locked: false,
    });
  }

  const withRooms = assignRoomsAutomatically(cohorts, { preserveLocked: false });

  return {
    year: detectedYear,
    cohorts: withRooms,
    holidays,
    monthCount,
    rawEntryCount: rawEntries.length,
  };
}

/**
 * Exports the schedule to an Excel (.xlsx) workbook formatted like the center's wallboard sheet
 * (팀 | 강의실 | 월~금 과정·업체·인원 | 휴가 및 특이사항) + Team Fairness Summary sheet.
 */
export function exportScheduleToExcel(workspace: WorkspaceState, singleMonth?: number): void {
  const wb = XLSX.utils.book_new();
  const teamMap = new Map<string, Team>(workspace.teams.map((t) => [t.id, t]));
  const activeMemberIds = new Set<string>();
  for (const t of workspace.teams) getActiveMembers(t).forEach((m) => activeMemberIds.add(m.id));
  const months = singleMonth ? [singleMonth] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const weeklyNotes = workspace.weeklyNotes ?? {};
  const dailyNotes = workspace.dailyNotes ?? {};

  const getTeamShort = (cohort: Cohort, date: string): string => {
    const subId = cohort.dayOverrides?.[date];
    if (subId && teamMap.has(subId)) {
      const pName = cohort.teamId ? teamMap.get(cohort.teamId)?.name.replace('팀', '') ?? '' : '';
      return `${teamMap.get(subId)!.name.replace('팀', '')}(대/${pName})`;
    }
    return cohort.teamId ? teamMap.get(cohort.teamId)?.name.replace('팀', '') ?? '' : '';
  };

  for (const month of months) {
    const weeks = getMonthWeeks(workspace.year, month);
    const aoa: (string | number)[][] = [];
    const merges: XLSX.Range[] = [];

    // Row 0: Title (A1:R1 = 18 cols: 팀, 강의실, 월~금 x3, 휴가 및 특이사항)
    aoa.push([`${workspace.year}년 ${month}월 일정표`]);
    merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 17 } });

    // Row 1-2: Column headers
    aoa.push([
      '팀',
      '강의실',
      '월', '', '',
      '화', '', '',
      '수', '', '',
      '목', '', '',
      '금', '', '',
      '근태 및 특이사항',
    ]);
    aoa.push([
      '',
      '',
      '과정', '업체', '인원',
      '과정', '업체', '인원',
      '과정', '업체', '인원',
      '과정', '업체', '인원',
      '과정', '업체', '인원',
      '',
    ]);
    merges.push({ s: { r: 1, c: 0 }, e: { r: 2, c: 0 } });
    merges.push({ s: { r: 1, c: 1 }, e: { r: 2, c: 1 } });
    merges.push({ s: { r: 1, c: 17 }, e: { r: 2, c: 17 } });
    for (let d = 0; d < 5; d++) {
      const c = 2 + d * 3;
      merges.push({ s: { r: 1, c }, e: { r: 1, c: c + 2 } });
    }

    for (const week of weeks) {
      const weekStartRow = aoa.length;

      // Build rightmost "휴가 및 특이사항" text for Mon..Fri + weekly note
      const leaveLines = week.weekdays.map((dt) => {
        const dow = getWeekdayName(getDayOfWeek(dt));
        const dayLvs = workspace.leaves.filter(
          (lv) => activeMemberIds.has(lv.memberId) && isDateInRange(dt, lv.startDate, lv.endDate),
        );
        const text = dayLvs
          .map(
            (lv) =>
              `${resolveMemberShortName(lv.memberId, lv.memberName, workspace.teams)}(${formatShortLeaveTag(
                lv.type,
                lv.note,
              )})`,
          )
          .join(', ');
        return `${dow}: ${text}`;
      });
      const wNote = weeklyNotes[week.monday]?.trim();
      if (wNote) leaveLines.push(`※ ${wNote}`);
      const rightSummaryText = leaveLines.join('\n');

      // Date header row (date + holiday & daily memo right beside the date)
      const dateRow: (string | number)[] = ['', ''];
      for (const dt of week.weekdays) {
        const dayNum = Number(dt.slice(8, 10));
        const mNum = Number(dt.slice(5, 7));
        const holiday = workspace.holidays[dt] ?? '';
        const memo = dailyNotes[dt]?.trim() ?? '';
        const sideText = [holiday, memo].filter(Boolean).join(' · ');
        dateRow.push(mNum === month ? `${dayNum}일` : `${mNum}/${dayNum}일`);
        dateRow.push(sideText);
        dateRow.push('');
      }
      dateRow.push(rightSummaryText);
      aoa.push(dateRow);

      // 5 Room rows (1, 2, 3, 4, 관제동)
      for (const room of ROOMS) {
        const roomWeekTeams: string[] = [];
        const dayCells: (string | number)[] = [];

        for (const dt of week.weekdays) {
          const matched = workspace.cohorts.find(
            (c) => c.room === room && c.dates.includes(dt),
          );
          if (matched) {
            const tLabel = getTeamShort(matched, dt);
            if (tLabel && roomWeekTeams[roomWeekTeams.length - 1] !== tLabel) {
              roomWeekTeams.push(tLabel);
            }
            dayCells.push(
              matched.category,
              formatCohortDayLabel(matched, dt),
              matched.trainees || '',
            );
          } else {
            dayCells.push('', '', '');
          }
        }

        const teamSummary = roomWeekTeams.join('>');
        const roomLabel = room === '관제동' ? '관제동' : room.replace('강의실', '');
        aoa.push([teamSummary, roomLabel, ...dayCells, '']);
      }

      // Conditional weekend 1-line bar if Saturday/Sunday has courses
      const weekendCohorts = Array.from(
        new Map(
          workspace.cohorts
            .filter((c) => c.dates.includes(week.saturday) || c.dates.includes(week.sunday))
            .map((c) => [c.id, c]),
        ).values(),
      );
      if (weekendCohorts.length > 0) {
        const wkRowIdx = aoa.length;
        const wkSummary = weekendCohorts
          .map((c) => {
            const tm = c.teamId ? teamMap.get(c.teamId)?.name ?? '' : '미배정';
            return `[${tm}] ${c.room} ${c.category} ${c.label}(${c.trainees}명)`;
          })
          .join('  /  ');
        aoa.push([
          '주말',
          `${Number(week.saturday.slice(5, 7))}/${Number(week.saturday.slice(8, 10))}~${Number(week.sunday.slice(8, 10))}`,
          wkSummary,
          ...Array(14).fill(''),
          '',
        ]);
        merges.push({ s: { r: wkRowIdx, c: 2 }, e: { r: wkRowIdx, c: 16 } });
      }

      // Merge rightmost "휴가 및 특이사항" column across the entire week block
      const weekEndRow = aoa.length - 1;
      merges.push({ s: { r: weekStartRow, c: 17 }, e: { r: weekEndRow, c: 17 } });
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = merges;
    ws['!cols'] = [
      { wch: 7 }, // 팀
      { wch: 8 }, // 강의실
      ...Array.from({ length: 5 }).flatMap(() => [{ wch: 8 }, { wch: 13 }, { wch: 5 }]),
      { wch: 24 }, // 휴가 및 특이사항
    ];
    XLSX.utils.book_append_sheet(wb, ws, `${month}월`);
  }

  // Add Fairness Summary Sheet
  const { stats, conflicts } = analyzeSchedule(
    workspace.cohorts,
    workspace.teams,
    workspace.leaves,
    workspace.settings,
  );
  const statRows: (string | number)[][] = [
    [`${workspace.year}년 팀별 공정 배정 통계`],
    [],
    [
      '팀명',
      '활동 인원',
      '연간 총 일수',
      '연간 기수',
      '총 담당 인원(명)',
      '버스 기수',
      '버스 일수',
      '합반 횟수',
      '택양 단독(일)',
      '주말(택경) 횟수',
      '법정(합계)',
      '법정(택시)',
      '법정(화물)',
      '법정(택시+화물)',
      '법정(버스)',
      '일기(일)',
      '기피교육 합계(일)',
      '기타 단기(일)',
      '인원부족 경고',
      ...Array.from({ length: 12 }, (_, i) => `${i + 1}월 일수`),
    ],
    ...stats.map((s) => [
      s.teamName,
      s.activeMemberCount,
      s.totalDays,
      s.totalCohorts,
      s.totalTrainees,
      s.busCohorts,
      s.busDays,
      s.mergedTaxiCohorts,
      s.soloTaxiDays,
      s.weekendCohorts,
      s.beopjeongDays,
      s.beopjeongBreakdown['택시'] ?? 0,
      s.beopjeongBreakdown['화물'] ?? 0,
      s.beopjeongBreakdown['택시+화물'] ?? 0,
      s.beopjeongBreakdown['버스'] ?? 0,
      s.ilgiDays,
      s.dislikedDays,
      s.otherShortDays,
      s.understaffedCount,
      ...s.monthlyDays,
    ]),
    [],
    [`충돌/경고 내역 (${conflicts.length}건)`],
    ['구분', '날짜', '과정', '내용'],
    ...conflicts.map((c) => [
      c.severity === 'error' ? '오류' : '경고',
      c.date,
      c.cohortLabel,
      c.message,
    ]),
  ];

  const statWs = XLSX.utils.aoa_to_sheet(statRows);
  statWs['!cols'] = [
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 15 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 13 },
    { wch: 12 },
    { wch: 12 },
    ...Array.from({ length: 12 }, () => ({ wch: 8 })),
  ];
  XLSX.utils.book_append_sheet(wb, statWs, '팀별_공정성_통계');

  const suffix = singleMonth ? `${workspace.year}년_${singleMonth}월` : `${workspace.year}년_전체`;
  XLSX.writeFile(wb, `화성체험센터_시간표_${suffix}.xlsx`);
}

export function exportPeriodStatsToExcel(year: number, summary: PeriodProgressSummary): void {
  const wb = XLSX.utils.book_new();
  const modeLabel =
    summary.mode === 'cutoff'
      ? `${year}년 기준일 누적 진행률 (${summary.startDate} ~ ${summary.endDate})`
      : `${year}년 지정 기간 실적 (${summary.startDate} ~ ${summary.endDate})`;

  const overviewRows: (string | number)[][] = [
    [modeLabel],
    [],
    ['구분', '선택 기간/누적 실적', '연간 전체 계획', '잔여', '진행률(%)'],
    [
      '교육일수(일)',
      summary.periodDays,
      summary.annualTotalDays,
      summary.remainingDays,
      `${summary.daysProgressPct}%`,
    ],
    [
      '교육인원(명)',
      summary.periodTrainees,
      summary.annualTotalTrainees,
      summary.remainingTrainees,
      `${summary.traineesProgressPct}%`,
    ],
    [
      '완료 기수(기)',
      summary.completedCohorts,
      summary.annualTotalCohorts,
      summary.remainingCohorts,
      `${summary.cohortsProgressPct}%`,
    ],
    ['진행중/걸친 기수(기)', summary.inProgressCohorts, '-', '-', '-'],
    [],
    ['[과정별 진행 실적]'],
    ['과정', '기간 일수', '연간 일수', '진행률(%)', '기간 인원(명)', '연간 인원(명)', '완료 기수', '진행중 기수', '연간 기수'],
    ...summary.byCategory.flatMap((c) => {
      const mainRow: (string | number)[] = [
        c.category,
        c.periodDays,
        c.annualDays,
        `${c.progressPct}%`,
        c.periodTrainees,
        c.annualTrainees,
        c.completedCohorts,
        c.activeCohorts,
        c.annualCohorts,
      ];
      if (c.category === '법정' && summary.legalBreakdown.length > 0) {
        return [
          mainRow,
          ...summary.legalBreakdown.map((sub) => [
            `  └ 법정(${sub.subType})`,
            sub.periodDays,
            sub.annualDays,
            `${sub.progressPct}%`,
            sub.periodTrainees,
            sub.annualTrainees,
            sub.completedCohorts,
            sub.activeCohorts,
            sub.annualCohorts,
          ]),
        ];
      }
      return [mainRow];
    }),
    [],
    ['[팀별 기간 실적]'],
    [
      '팀명',
      '기간 일수',
      '연간 일수',
      '기간 비중(%)',
      '버스 일수',
      '버스 기수',
      '합반 일수',
      '택양 단독',
      '주말 일수',
      '법정 일수',
      '일기 일수',
      '기피 합계',
      '담당 인원(명)',
    ],
    ...summary.byTeam.map((t) => [
      t.teamName,
      t.periodDays,
      t.annualDays,
      `${t.sharePct}%`,
      t.busDays,
      t.busCohorts,
      t.mergedTaxiDays,
      t.soloTaxiDays,
      t.weekendDays,
      t.beopjeongDays,
      t.ilgiDays,
      t.dislikedDays,
      t.periodTrainees,
    ]),
  ];

  const ws = XLSX.utils.aoa_to_sheet(overviewRows);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 13 },
    { wch: 15 },
    { wch: 15 },
    { wch: 11 },
    { wch: 11 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, '기간별_진행통계');

  XLSX.writeFile(wb, `화성체험센터_진행통계_${summary.startDate}_${summary.endDate}.xlsx`);
}
