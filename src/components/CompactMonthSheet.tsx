import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  Printer,
  RefreshCw,
  Unlock,
} from 'lucide-react';
import {
  Cohort,
  ConflictItem,
  CourseCategory,
  LeaveEntry,
  LeaveType,
  RoomId,
  ROOMS,
  Team,
} from '../types/schedule';
import { getActiveMembers, resolveMemberShortName } from '../data/default2027';
import {
  getDayOfWeek,
  getMonthWeeks,
  getWeekdayName,
  isDateInRange,
  WeekBlock,
} from '../utils/dateUtils';
import { getTeamPalette } from '../utils/themeUtils';

export function formatShortLeaveTag(type: LeaveType, note?: string): string {
  if (note && note.trim().length > 0 && note.trim().length <= 6) {
    return note.trim();
  }
  switch (type) {
    case '연차':
      return '휴';
    case '반차(오전)':
      return '오전반';
    case '반차(오후)':
      return '오후반';
    case '대체휴무':
      return '대휴';
    case '공가/출장':
      return '출장';
    case '외근':
      return '외근';
    case '교육/훈련':
      return '교육';
    case '병가':
      return '병가';
    default:
      return '기타';
  }
}

export function formatShortMemberName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  // If typical Korean name (2~4 hangul chars without digits), show surname (1 char) like "안(휴)", "강(휴)"
  if (/^[가-힣]{2,4}$/.test(trimmed)) {
    return trimmed[0];
  }
  return trimmed;
}

export function formatCohortDayLabel(c: Cohort, date: string): string {
  // Remove redundant "(합반)" suffix in compact view to keep cells ultra-clean like the photo
  const cleanLabel = c.label.replace(/\(합반\)/g, '').trim();
  const totalLen = c.dates.length;
  if (totalLen <= 1) return cleanLabel;

  const dayIdx = c.dates.indexOf(date) + 1;
  // For 10-day bus or cross-week 3rd taxi (or 5-day bus), show "고용 1기-1", "3기-4" just like the photo!
  if (c.category === '버신10' || c.category === '버신5' || (c.category === '택양' && !c.isMergedTaxi)) {
    return `${cleanLabel}-${dayIdx}`;
  }
  return cleanLabel;
}

function getCompactCourseFill(cat: CourseCategory, room: RoomId, isMerged?: boolean): string {
  switch (cat) {
    case '택양':
      return isMerged || room === '1강의실' || room === '2강의실'
        ? 'bg-[#c5e0b4] text-emerald-950'
        : 'bg-[#e2f0d9] text-emerald-950';
    case '버신10':
      return room === '관제동'
        ? 'bg-[#6c85a6] text-white'
        : 'bg-[#d6dce5] text-slate-900';
    case '버신5':
      return 'bg-[#d9f2a6] text-lime-950';
    case '법정':
      return 'bg-[#c81e2b] text-white';
    case '택경':
      return 'bg-[#b85414] text-white';
    case '버심':
      return 'bg-[#f4b400] text-slate-950';
    case '일기':
    case '버기':
    case '화기':
      return 'bg-[#fef08a] text-slate-900';
    case '에코':
      return 'bg-[#86efac] text-emerald-950';
    default:
      return 'bg-slate-200 text-slate-900';
  }
}

interface CompactMonthSheetProps {
  year: number;
  selectedMonth: number;
  onSelectMonth: (m: number) => void;
  cohorts: Cohort[];
  teams: Team[];
  leaves: LeaveEntry[];
  holidays: Record<string, string>;
  weeklyNotes: Record<string, string>;
  dailyNotes: Record<string, string>;
  conflicts: ConflictItem[];
  teamFilter: string;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onEditCohort: (c: Cohort) => void;
  onAddCohort: (date: string, room: RoomId) => void;
  onOpenWeekLeaveMemo: (week: WeekBlock, label: string) => void;
  onEditDateMemo: (date: string) => void;
  onAutoAssignFromDate: (fromDate: string, label: string) => void;
  onToggleLockWeek: (dates: string[], lock: boolean) => void;
}

type FontScaleKey = 'sm' | 'md' | 'lg' | 'xl';

const FONT_SCALE_ORDER: FontScaleKey[] = ['sm', 'md', 'lg', 'xl'];
const FONT_SCALE_STORAGE_KEY = 'hwaseong_sheet_font_scale_v1';

const FONT_SCALES: Record<
  FontScaleKey,
  {
    label: string;
    table: string;
    th: string;
    subTh: string;
    date: string;
    holiday: string;
    memo: string;
    room: string;
    teamBadge: string;
    inlineTeam: string;
    leave: string;
    note: string;
    weekend: string;
    colTeam: string;
    colRoom: string;
    colCat: string;
    colCount: string;
    colLeave: string;
  }
> = {
  sm: {
    label: '작게',
    table: 'text-[11px] leading-[1.15]',
    th: 'text-[11px]',
    subTh: 'text-[10px]',
    date: 'text-[10px]',
    holiday: 'text-[9px] leading-[13px]',
    memo: 'text-[9px] leading-[13px]',
    room: 'text-[10px]',
    teamBadge: 'text-[10px] leading-[14px] px-1',
    inlineTeam: 'text-[9px] leading-[12px]',
    leave: 'text-[10px] leading-[1.2]',
    note: 'text-[9px]',
    weekend: 'text-[10px] leading-[15px]',
    colTeam: 'w-[48px]',
    colRoom: 'w-[44px]',
    colCat: 'w-[46px]',
    colCount: 'w-[28px]',
    colLeave: 'w-[160px]',
  },
  md: {
    label: '보통',
    table: 'text-[12.5px] leading-[1.15]',
    th: 'text-[12px]',
    subTh: 'text-[11px]',
    date: 'text-[11px]',
    holiday: 'text-[10px] leading-[14px]',
    memo: 'text-[10px] leading-[14px]',
    room: 'text-[11.5px]',
    teamBadge: 'text-[11px] leading-[15px] px-1',
    inlineTeam: 'text-[10px] leading-[13px]',
    leave: 'text-[11.5px] leading-[1.2]',
    note: 'text-[10px]',
    weekend: 'text-[11px] leading-[16px]',
    colTeam: 'w-[52px]',
    colRoom: 'w-[48px]',
    colCat: 'w-[52px]',
    colCount: 'w-[32px]',
    colLeave: 'w-[175px]',
  },
  lg: {
    label: '크게',
    table: 'text-[14px] leading-[1.12]',
    th: 'text-[13px]',
    subTh: 'text-[11.5px]',
    date: 'text-[12px]',
    holiday: 'text-[10.5px] leading-[14px]',
    memo: 'text-[10.5px] leading-[14px]',
    room: 'text-[12.5px]',
    teamBadge: 'text-[12px] leading-[16px] px-1.5',
    inlineTeam: 'text-[10.5px] leading-[14px]',
    leave: 'text-[12.5px] leading-[1.18]',
    note: 'text-[11px]',
    weekend: 'text-[12px] leading-[17px]',
    colTeam: 'w-[56px]',
    colRoom: 'w-[52px]',
    colCat: 'w-[56px]',
    colCount: 'w-[34px]',
    colLeave: 'w-[190px]',
  },
  xl: {
    label: '특대',
    table: 'text-[15.5px] leading-[1.12]',
    th: 'text-[14px]',
    subTh: 'text-[12px]',
    date: 'text-[13px]',
    holiday: 'text-[11.5px] leading-[15px]',
    memo: 'text-[11.5px] leading-[15px]',
    room: 'text-[13.5px]',
    teamBadge: 'text-[13px] leading-[17px] px-1.5',
    inlineTeam: 'text-[11.5px] leading-[15px]',
    leave: 'text-[13.5px] leading-[1.18]',
    note: 'text-[12px]',
    weekend: 'text-[13px] leading-[18px]',
    colTeam: 'w-[60px]',
    colRoom: 'w-[56px]',
    colCat: 'w-[62px]',
    colCount: 'w-[38px]',
    colLeave: 'w-[205px]',
  },
};

function loadSavedFontScale(): FontScaleKey {
  try {
    const raw = localStorage.getItem(FONT_SCALE_STORAGE_KEY);
    if (raw === 'sm' || raw === 'md' || raw === 'lg' || raw === 'xl') return raw;
  } catch {
    // ignore
  }
  return 'lg'; // 기본값을 '크게'로 설정해 전자칠판 가독성 대폭 향상
}

export const CompactMonthSheet: React.FC<CompactMonthSheetProps> = ({
  year,
  selectedMonth,
  onSelectMonth,
  cohorts,
  teams,
  leaves,
  holidays,
  weeklyNotes,
  dailyNotes,
  conflicts,
  teamFilter,
  isFullscreen,
  onToggleFullscreen,
  onEditCohort,
  onAddCohort,
  onOpenWeekLeaveMemo,
  onEditDateMemo,
  onAutoAssignFromDate,
  onToggleLockWeek,
}) => {
  const [shortLeaveNames, setShortLeaveNames] = useState<boolean>(true);
  const [fontScale, setFontScale] = useState<FontScaleKey>(() => loadSavedFontScale());

  const updateFontScale = (next: FontScaleKey) => {
    setFontScale(next);
    try {
      localStorage.setItem(FONT_SCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const stepFontScale = (delta: -1 | 1) => {
    const idx = FONT_SCALE_ORDER.indexOf(fontScale);
    const nextIdx = Math.max(0, Math.min(FONT_SCALE_ORDER.length - 1, idx + delta));
    updateFontScale(FONT_SCALE_ORDER[nextIdx]);
  };

  const fs = FONT_SCALES[fontScale];
  const weeks = useMemo(() => getMonthWeeks(year, selectedMonth), [year, selectedMonth]);
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const activeMemberIds = useMemo(() => {
    const s = new Set<string>();
    for (const t of teams) getActiveMembers(t).forEach((m) => s.add(m.id));
    return s;
  }, [teams]);

  const cellIndex = useMemo(() => {
    const map = new Map<string, Cohort[]>();
    for (const c of cohorts) {
      for (const d of c.dates) {
        const key = `${c.room}|${d}`;
        const arr = map.get(key) ?? [];
        arr.push(c);
        map.set(key, arr);
      }
    }
    return map;
  }, [cohorts]);

  const conflictCellSet = useMemo(() => {
    const set = new Set<string>();
    for (const cf of conflicts) {
      if (cf.severity === 'error' || cf.type === 'understaffed') {
        set.add(`${cf.cohortId}|${cf.date}`);
      }
    }
    return set;
  }, [conflicts]);

  const getLeavesForDate = (date: string) => {
    return leaves.filter(
      (lv) => activeMemberIds.has(lv.memberId) && isDateInRange(date, lv.startDate, lv.endDate),
    );
  };

  const isTight = isFullscreen || weeks.length >= 6;

  const toolbarBar = (
    <div
      className={`flex shrink-0 flex-wrap items-center justify-between gap-1.5 bg-slate-100/95 px-2.5 ${
        isFullscreen
          ? 'border-t-2 border-slate-800 py-1.5'
          : 'border-b-2 border-slate-800 py-1.5'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {isFullscreen && (
          <div className="no-print flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => onSelectMonth(selectedMonth === 1 ? 12 : selectedMonth - 1)}
              className="rounded border border-slate-300 bg-white p-0.5 hover:bg-slate-100"
              title="이전 달"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onSelectMonth(selectedMonth === 12 ? 1 : selectedMonth + 1)}
              className="rounded border border-slate-300 bg-white p-0.5 hover:bg-slate-100"
              title="다음 달"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <h2
          className={`font-black tracking-tight text-slate-900 ${
            isFullscreen ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
          }`}
        >
          {year}년 {selectedMonth}월 일정표
        </h2>
        {isFullscreen ? (
          <div className="no-print ml-1 hidden items-center gap-0.5 lg:flex">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSelectMonth(m)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold transition ${
                  m === selectedMonth
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-200'
                }`}
              >
                {m}월
              </button>
            ))}
          </div>
        ) : (
          <span className="hidden rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200 sm:inline">
            칸 클릭: 일정 수정 · 날짜 클릭: 날짜 옆 메모 · 우측 클릭: 근태 입력
          </span>
        )}
      </div>

      <div className="no-print flex flex-wrap items-center gap-1">
        {/* Font Size Control (A- / size / A+) */}
        <div className="inline-flex items-center overflow-hidden rounded-md border border-slate-300 bg-white">
          <button
            type="button"
            onClick={() => stepFontScale(-1)}
            disabled={fontScale === 'sm'}
            className="px-1.5 py-0.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 disabled:opacity-35"
            title="글씨 작게"
          >
            A-
          </button>
          <button
            type="button"
            onClick={() => {
              const idx = FONT_SCALE_ORDER.indexOf(fontScale);
              updateFontScale(FONT_SCALE_ORDER[(idx + 1) % FONT_SCALE_ORDER.length]);
            }}
            className="border-x border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
            title="클릭하여 글씨 크기 순환 (작게/보통/크게/특대)"
          >
            글씨:{fs.label}
          </button>
          <button
            type="button"
            onClick={() => stepFontScale(1)}
            disabled={fontScale === 'xl'}
            className="px-1.5 py-0.5 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100 disabled:opacity-35"
            title="글씨 크게"
          >
            A+
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShortLeaveNames(!shortLeaveNames)}
          className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
          title="우측 근태 표기 방식 전환"
        >
          근태: {shortLeaveNames ? '간략' : '전체'}
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
        >
          <Printer className="h-3 w-3" />
          인쇄
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold transition ${
            isFullscreen
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'border border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
          }`}
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="h-3 w-3" /> 전체화면 닫기
            </>
          ) : (
            <>
              <Maximize2 className="h-3 w-3" /> 모니터 전체화면
            </>
          )}
        </button>
      </div>
    </div>
  );

  const sheetContent = (
    <div
      className={`flex flex-col bg-white ${
        isFullscreen
          ? 'fixed top-0 right-0 bottom-0 left-0 z-40 h-screen w-screen overflow-hidden p-1.5 sm:p-2'
          : 'overflow-hidden rounded-2xl border border-slate-300 shadow-sm'
      }`}
    >
      {/* Normal mode: toolbar at top */}
      {!isFullscreen && toolbarBar}

      {/* Main Single-Screen Table: fills exact 100% height in fullscreen so all 5 weeks ALWAYS fit! */}
      <div
        className={`flex-1 min-h-0 overflow-x-auto ${
          isFullscreen ? 'overflow-y-auto' : ''
        }`}
      >
        <table
          className={`w-full min-w-[1040px] table-fixed border-collapse ${
            isFullscreen ? 'h-full' : ''
          } ${fs.table}`}
        >
          <colgroup>
            <col className={fs.colTeam} />
            <col className={fs.colRoom} />
            {/* 5 weekdays x (과정, 업체 flex, 인원) */}
            {Array.from({ length: 5 }).map((_, i) => (
              <React.Fragment key={i}>
                <col className={fs.colCat} />
                <col />
                <col className={fs.colCount} />
              </React.Fragment>
            ))}
            <col className={fs.colLeave} />
          </colgroup>

          <thead>
            <tr className={`border-b border-slate-700 bg-slate-200/90 text-slate-950 ${fs.th}`}>
              <th
                rowSpan={2}
                className="border-r border-slate-400 px-1 py-0.5 text-center font-extrabold"
              >
                팀
              </th>
              <th
                rowSpan={2}
                className="border-r-2 border-slate-700 px-0.5 py-0.5 text-center font-extrabold"
              >
                강의실
              </th>
              {['월', '화', '수', '목', '금'].map((dayName) => (
                <th
                  key={dayName}
                  colSpan={3}
                  className="border-r-2 border-slate-700 py-0.5 text-center font-extrabold"
                >
                  {dayName}
                </th>
              ))}
              <th
                rowSpan={2}
                className="bg-amber-50/90 px-1.5 py-0.5 text-center font-extrabold text-slate-950"
              >
                근태 및 특이사항
              </th>
            </tr>
            <tr className={`border-b-2 border-slate-800 bg-slate-100 font-bold text-slate-700 ${fs.subTh}`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <React.Fragment key={i}>
                  <th className="border-r border-slate-300 py-0.5 text-center">과정</th>
                  <th className="border-r border-slate-300 py-0.5 text-center">업체</th>
                  <th className="border-r-2 border-slate-700 py-0.5 text-center">인원</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>

          <tbody>
            {weeks.map((week, wIdx) => {
              const weekendCohorts = Array.from(
                new Map(
                  ROOMS.flatMap((r) => [
                    ...(cellIndex.get(`${r}|${week.saturday}`) ?? []),
                    ...(cellIndex.get(`${r}|${week.sunday}`) ?? []),
                  ]).map((c) => [c.id, c]),
                ).values(),
              );
              const weekAllCohorts = ROOMS.flatMap((r) =>
                week.allDates.flatMap((d) => cellIndex.get(`${r}|${d}`) ?? []),
              );
              const allLocked = weekAllCohorts.length > 0 && weekAllCohorts.every((c) => c.locked);
              const extraRows = weekendCohorts.length > 0 ? 1 : 0;
              const rightColSpan = 1 + ROOMS.length + extraRows;
              const wNote = weeklyNotes[week.monday] ?? '';

              return (
                <React.Fragment key={week.monday}>
                  {/* Date Header Row for this Week */}
                  <tr
                    className={`border-t-2 border-slate-800 bg-slate-100/80 ${
                      isFullscreen ? '' : 'h-[20px]'
                    }`}
                  >
                    <td
                      colSpan={2}
                      className="border-r-2 border-b border-slate-700 px-0.5 py-0 text-center"
                    >
                      <div className="flex items-center justify-center gap-0.5">
                        <span className={`font-extrabold text-slate-700 ${fs.date}`}>{wIdx + 1}주</span>
                        <button
                          type="button"
                          onClick={() =>
                            onAutoAssignFromDate(
                              week.monday,
                              `${selectedMonth}월 ${wIdx + 1}주차 이후`,
                            )
                          }
                          className="no-print rounded p-0.5 text-slate-400 hover:bg-blue-100 hover:text-blue-700"
                          title="이 주부터 연말까지 균등 재배정"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleLockWeek(week.allDates, !allLocked)}
                          className={`no-print rounded p-0.5 ${
                            allLocked
                              ? 'text-amber-600 hover:bg-amber-100'
                              : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700'
                          }`}
                          title={allLocked ? '주차 잠금 해제' : '주차 잠금'}
                        >
                          {allLocked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                        </button>
                      </div>
                    </td>

                    {week.weekdays.map((d) => {
                      const dMonth = Number(d.slice(5, 7));
                      const dDay = Number(d.slice(8, 10));
                      const holiday = holidays[d];
                      const memo = dailyNotes[d]?.trim() ?? '';
                      const isOther = dMonth !== selectedMonth;
                      return (
                        <td
                          key={d}
                          colSpan={3}
                          onClick={() => onEditDateMemo(d)}
                          className={`group/dt cursor-pointer border-r-2 border-b border-slate-700 px-1 py-0 transition hover:bg-amber-50/70 ${
                            holiday
                              ? 'bg-rose-50/80 text-rose-700'
                              : isOther
                                ? 'bg-slate-200/50 text-slate-400'
                                : 'bg-white text-slate-900'
                          }`}
                          title={
                            memo
                              ? `${dMonth}/${dDay}일 메모: ${memo} (클릭하여 수정)`
                              : `${dMonth}/${dDay}일 클릭하여 날짜 옆 메모 추가`
                          }
                        >
                          <div className="flex items-center gap-1 overflow-hidden">
                            <span
                              className={`shrink-0 font-extrabold ${fs.date} ${
                                holiday ? 'text-rose-600' : ''
                              }`}
                            >
                              {isOther ? `${dMonth}/${dDay}일` : `${dDay}일`}
                            </span>
                            {holiday && (
                              <span className={`shrink-0 rounded bg-rose-100 px-1 font-bold text-rose-700 ${fs.holiday}`}>
                                {holiday}
                              </span>
                            )}
                            {memo ? (
                              <span className={`min-w-0 flex-1 truncate rounded bg-amber-100/90 px-1 font-bold text-amber-950 ${fs.memo}`}>
                                {memo}
                              </span>
                            ) : (
                              <span className="no-print ml-auto hidden shrink-0 text-[9px] font-semibold text-slate-400 group-hover/dt:inline">
                                +메모
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}

                    {/* Rightmost Merged "근태 및 특이사항" Column for this entire Week */}
                    <td
                      rowSpan={rightColSpan}
                      onClick={() => onOpenWeekLeaveMemo(week, `${selectedMonth}월 ${wIdx + 1}주차`)}
                      className="group/lv cursor-pointer border-b-2 border-slate-800 bg-amber-50/30 px-1.5 py-0.5 align-middle transition hover:bg-amber-50"
                      title="클릭하여 이 주 근태 입력/수정 및 특이사항 메모 관리"
                    >
                      <div className="relative flex h-full flex-col justify-center gap-0.5">
                        <div className={isTight ? 'space-y-0' : 'space-y-0.5'}>
                          {week.weekdays.map((d) => {
                            const dow = getWeekdayName(getDayOfWeek(d));
                            const dayLvs = getLeavesForDate(d);
                            return (
                              <div
                                key={d}
                                className={`flex items-baseline gap-1 ${fs.leave}`}
                              >
                                <span className="w-4 shrink-0 font-extrabold text-slate-700">
                                  {dow}:
                                </span>
                                <div className="flex min-w-0 flex-1 flex-wrap gap-x-1">
                                  {dayLvs.map((lv) => {
                                    const tm = teamMap.get(lv.teamId);
                                    const pal = getTeamPalette(tm?.color);
                                    const shortDisplayName = resolveMemberShortName(
                                      lv.memberId,
                                      lv.memberName,
                                      teams,
                                    );
                                    const display = shortLeaveNames
                                      ? `${shortDisplayName}(${formatShortLeaveTag(
                                          lv.type,
                                          lv.note,
                                        )})`
                                      : `${tm?.name ?? ''} ${lv.memberName}(${lv.note || lv.type})`;
                                    return (
                                      <span
                                        key={lv.id}
                                        className="inline-flex items-center gap-0.5 font-extrabold text-slate-950"
                                      >
                                        <span className={`inline-block h-1.5 w-1.5 rounded-full ${pal.dot}`} />
                                        {display}
                                      </span>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {wNote && (
                          <div className={`truncate rounded bg-white/80 px-1 py-0.5 font-bold text-blue-800 ring-1 ring-blue-100 ${fs.note}`}>
                            {wNote}
                          </div>
                        )}

                        <span className="no-print absolute top-0 right-0 rounded bg-white/90 p-0.5 text-slate-400 opacity-0 shadow-sm ring-1 ring-slate-200 transition group-hover/lv:opacity-100">
                          <Pencil className="h-2.5 w-2.5 text-amber-600" />
                        </span>
                      </div>
                    </td>
                  </tr>

                  {/* 5 Classroom Rows (1, 2, 3, 4, 관제동) */}
                  {ROOMS.map((room, rIdx) => {
                    const weekTeams: Team[] = [];
                    let roomHasIssue = false;
                    let roomHasMerged = false;

                    for (const d of week.weekdays) {
                      const items = cellIndex.get(`${room}|${d}`) ?? [];
                      for (const c of items) {
                        if (c.isMergedTaxi) roomHasMerged = true;
                        if (conflictCellSet.has(`${c.id}|${d}`)) roomHasIssue = true;
                        const effId = c.dayOverrides?.[d] ?? c.teamId;
                        const tm = effId ? teamMap.get(effId) : undefined;
                        if (tm && weekTeams[weekTeams.length - 1]?.id !== tm.id) {
                          weekTeams.push(tm);
                        }
                      }
                    }

                    const roomShort = room === '관제동' ? '관제' : room.replace('강의실', '');
                    const isLastRoom = rIdx === ROOMS.length - 1 && extraRows === 0;

                    return (
                      <tr
                        key={room}
                        className={`${isFullscreen ? '' : 'h-[20px]'} ${
                          isLastRoom ? 'border-b-2 border-slate-800' : 'border-b border-slate-200'
                        } hover:bg-slate-50/70`}
                      >
                        {/* 팀 Column */}
                        <td className="border-r border-slate-400 bg-white px-0.5 py-0 text-center">
                          <div className="flex flex-wrap items-center justify-center gap-0.5">
                            {weekTeams.map((tm, i) => {
                              const pal = getTeamPalette(tm.color);
                              const dimmed = teamFilter !== 'ALL' && tm.id !== teamFilter;
                              return (
                                <React.Fragment key={`${tm.id}-${i}`}>
                                  {i > 0 && <span className="text-[8px] font-bold text-slate-400">›</span>}
                                  <span
                                    className={`inline-block rounded py-0 font-extrabold ${fs.teamBadge} ${pal.badge} ${
                                      dimmed ? 'opacity-25' : ''
                                    }`}
                                  >
                                    {tm.name.replace('팀', '')}
                                  </span>
                                </React.Fragment>
                              );
                            })}
                            {roomHasIssue && (
                              <AlertTriangle className="h-2.5 w-2.5 shrink-0 text-red-600" />
                            )}
                          </div>
                        </td>

                        {/* 강의실 Column */}
                        <td
                          className={`border-r-2 border-slate-700 px-0.5 py-0 text-center font-extrabold ${fs.room} ${
                            room === '관제동'
                              ? 'bg-indigo-50 text-indigo-900'
                              : roomHasMerged
                                ? 'bg-orange-50/80 text-orange-900'
                                : 'bg-slate-50 text-slate-800'
                          }`}
                        >
                          <span>{roomShort}</span>
                          {roomHasMerged && (room === '1강의실' || room === '2강의실') && (
                            <span className="ml-0.5 text-[8px] font-bold text-orange-600">합</span>
                          )}
                        </td>

                        {/* Mon..Fri (과정 | 업체 | 인원) */}
                        {week.weekdays.map((d) => {
                          const items = cellIndex.get(`${room}|${d}`) ?? [];
                          const c = items[0];

                          if (!c) {
                            return (
                              <React.Fragment key={d}>
                                <td
                                  colSpan={3}
                                  onClick={() => onAddCohort(d, room)}
                                  className="cursor-pointer border-r-2 border-slate-700 bg-white px-1 py-0 hover:bg-blue-50/40"
                                  title={`${d} ${room} 클릭하여 일정 추가`}
                                />
                              </React.Fragment>
                            );
                          }

                          const subId = c.dayOverrides?.[d];
                          const effTeamId = subId ?? c.teamId;
                          const effTeam = effTeamId ? teamMap.get(effTeamId) : undefined;
                          const hasIssue = conflictCellSet.has(`${c.id}|${d}`);
                          const dimmed = teamFilter !== 'ALL' && effTeamId !== teamFilter;
                          const courseFill = getCompactCourseFill(c.category, c.room, c.isMergedTaxi);
                          const displayLabel = formatCohortDayLabel(c, d);
                          const showInlineTeam = weekTeams.length > 1 || Boolean(subId);

                          return (
                            <React.Fragment key={d}>
                              {/* 과정 */}
                              <td
                                onClick={() => onEditCohort(c)}
                                className={`cursor-pointer border-r border-slate-300 px-0.5 py-0 text-center font-extrabold transition hover:opacity-90 ${courseFill} ${
                                  dimmed ? 'opacity-20' : ''
                                } ${hasIssue ? 'ring-2 ring-inset ring-red-500' : ''}`}
                                title={`${c.category} ${c.label} (${effTeam?.name ?? '미배정'}) - 클릭하여 수정`}
                              >
                                <div className="flex items-center justify-center gap-0.5">
                                  <span className="truncate">{c.category}</span>
                                  {c.locked && <Lock className="h-2 w-2 shrink-0 opacity-75" />}
                                </div>
                              </td>

                              {/* 업체 / 기수 */}
                              <td
                                onClick={() => onEditCohort(c)}
                                className={`cursor-pointer border-r border-slate-300 px-1 py-0 transition hover:bg-blue-50/60 ${
                                  hasIssue ? 'bg-red-50' : 'bg-white'
                                } ${dimmed ? 'opacity-20' : ''}`}
                                title={`${c.category} ${c.label}${c.notes ? ` / ${c.notes}` : ''}`}
                              >
                                <div className="flex items-center justify-between gap-0.5">
                                  <span className="truncate font-bold text-slate-950">
                                    {displayLabel}
                                  </span>
                                  {showInlineTeam && effTeam && (
                                    <span
                                      className={`shrink-0 rounded px-0.5 font-extrabold ${fs.inlineTeam} ${
                                        subId
                                          ? 'bg-amber-200 text-amber-950'
                                          : getTeamPalette(effTeam.color).badge
                                      }`}
                                    >
                                      {effTeam.name.replace('팀', '')}
                                      {subId ? '대' : ''}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* 인원 */}
                              <td
                                onClick={() => onEditCohort(c)}
                                className={`cursor-pointer border-r-2 border-slate-700 px-0.5 py-0 text-right font-bold tabular-nums text-slate-900 transition hover:bg-blue-50/60 ${
                                  hasIssue ? 'bg-red-50 text-red-700' : 'bg-white'
                                } ${dimmed ? 'opacity-20' : ''}`}
                              >
                                {c.trainees > 0 ? c.trainees : ''}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>
                    );
                  })}

                  {/* Conditional 1-Line Weekend Bar */}
                  {weekendCohorts.length > 0 && (
                    <tr className="border-b-2 border-slate-800 bg-indigo-50/70">
                      <td
                        colSpan={2}
                        className={`border-r-2 border-slate-700 px-0.5 py-0 text-center font-extrabold text-indigo-900 ${fs.weekend}`}
                      >
                        토·일
                      </td>
                      <td colSpan={15} className="border-r-2 border-slate-700 px-1.5 py-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`font-extrabold text-indigo-800 ${fs.weekend}`}>
                            주말 ({Number(week.saturday.slice(5, 7))}/{Number(week.saturday.slice(8, 10))}~
                            {Number(week.sunday.slice(8, 10))})
                          </span>
                          {weekendCohorts.map((c) => {
                            const tm = c.teamId ? teamMap.get(c.teamId) : undefined;
                            const pal = getTeamPalette(tm?.color);
                            const dimmed = teamFilter !== 'ALL' && c.teamId !== teamFilter;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => onEditCohort(c)}
                                className={`inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-1.5 py-0 font-bold text-slate-900 hover:bg-indigo-50 ${fs.weekend} ${
                                  dimmed ? 'opacity-25' : ''
                                }`}
                              >
                                {tm && (
                                  <span className={`rounded px-1 font-extrabold ${fs.inlineTeam} ${pal.badge}`}>
                                    {tm.name}
                                  </span>
                                )}
                                <span className={`rounded bg-[#b85414] px-1 text-white ${fs.inlineTeam}`}>
                                  {c.category}
                                </span>
                                <span>{c.room}</span>
                                <span className="text-slate-700">{c.label}</span>
                                {c.trainees > 0 && <span className="text-slate-500">{c.trainees}명</span>}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Fullscreen mode: toolbar pinned to the bottom for easy wallboard reach */}
      {isFullscreen && toolbarBar}
    </div>
  );

  return sheetContent;
};
