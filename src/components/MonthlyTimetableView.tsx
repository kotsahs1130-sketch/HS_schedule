import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Download,
  LayoutGrid,
  List,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Table2,
  Unlock,
  UserMinus,
} from 'lucide-react';
import {
  Cohort,
  ConflictItem,
  LeaveEntry,
  RoomId,
  ROOMS,
  ScheduleSettings,
  Team,
} from '../types/schedule';
import { getMonthWeeks, getWeekdayName, getDayOfWeek, isDateInRange, WeekBlock } from '../utils/dateUtils';
import { getCategoryChipStyle, getRoomMeta, getTeamPalette } from '../utils/themeUtils';
import { getActiveMembers } from '../data/default2027';
import { CompactMonthSheet } from './CompactMonthSheet';
import { QuickLeaveMemoModal } from './QuickLeaveMemoModal';
import { QuickDateMemoModal } from './QuickDateMemoModal';

interface MonthlyTimetableViewProps {
  year: number;
  selectedMonth: number;
  onSelectMonth: (m: number) => void;
  cohorts: Cohort[];
  teams: Team[];
  leaves: LeaveEntry[];
  holidays: Record<string, string>;
  weeklyNotes: Record<string, string>;
  dailyNotes: Record<string, string>;
  settings: ScheduleSettings;
  conflicts: ConflictItem[];
  onEditCohort: (cohort: Cohort) => void;
  onAddCohort: (date?: string, room?: RoomId) => void;
  onAddLeave: (leave: LeaveEntry) => void;
  onUpdateLeave: (leave: LeaveEntry) => void;
  onDeleteLeave: (leaveId: string) => void;
  onSaveNotes: (weekMonday: string, weeklyNote: string, dailyNotes: Record<string, string>) => void;
  onSaveSingleDateMemo: (date: string, memo: string) => void;
  onAutoAssignMonth: (month: number) => void;
  onAutoAssignFromDate: (fromDate: string, label: string) => void;
  onAutoAssignAll: () => void;
  onToggleLockWeek: (dates: string[], lock: boolean) => void;
  onExportMonthExcel: (month: number) => void;
}

export const MonthlyTimetableView: React.FC<MonthlyTimetableViewProps> = ({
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
  onEditCohort,
  onAddCohort,
  onAddLeave,
  onUpdateLeave,
  onDeleteLeave,
  onSaveNotes,
  onSaveSingleDateMemo,
  onAutoAssignMonth,
  onAutoAssignFromDate,
  onAutoAssignAll,
  onToggleLockWeek,
  onExportMonthExcel,
}) => {
  const [teamFilter, setTeamFilter] = useState<string>('ALL');
  const [desktopMode, setDesktopMode] = useState<'compact' | 'detail'>('compact');
  const [mobileMode, setMobileMode] = useState<'cards' | 'compact'>('cards');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [selectedMobileWeekIdx, setSelectedMobileWeekIdx] = useState<number>(0);
  const [leaveModalWeek, setLeaveModalWeek] = useState<{ week: WeekBlock; label: string } | null>(null);
  const [memoModalDate, setMemoModalDate] = useState<string | null>(null);

  const handleToggleFullscreen = () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => void;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => void;
      };
      if (next) {
        if (el.requestFullscreen) {
          void el.requestFullscreen().catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
      } else {
        if (doc.fullscreenElement && doc.exitFullscreen) {
          void doc.exitFullscreen().catch(() => {});
        } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        }
      }
    } catch {
      // fallback to CSS fixed fullscreen only
    }
  };

  const weeks = useMemo(() => getMonthWeeks(year, selectedMonth), [year, selectedMonth]);
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  // Reset mobile week index if out of bounds when switching month
  const safeMobileWeekIdx = selectedMobileWeekIdx < weeks.length ? selectedMobileWeekIdx : 0;

  // Index cohorts by room+date for O(1) lookup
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

  // Index leaves by date for display inside calendar headers
  const leavesByDate = useMemo(() => {
    const map = new Map<string, Array<{ teamName: string; memberName: string; type: string }>>();
    const activeMemberIds = new Set<string>();
    for (const t of teams) {
      getActiveMembers(t).forEach((m) => activeMemberIds.add(m.id));
    }
    for (const lv of leaves) {
      if (!activeMemberIds.has(lv.memberId)) continue;
      const tName = teamMap.get(lv.teamId)?.name ?? '';
      for (const w of weeks) {
        for (const d of w.allDates) {
          if (isDateInRange(d, lv.startDate, lv.endDate)) {
            const arr = map.get(d) ?? [];
            arr.push({ teamName: tName, memberName: lv.memberName, type: lv.type });
            map.set(d, arr);
          }
        }
      }
    }
    return map;
  }, [leaves, teams, teamMap, weeks]);

  // Monthly summary metrics
  const monthPrefix = `${year}-${String(selectedMonth).padStart(2, '0')}`;
  const monthSummary = useMemo(() => {
    let totalTrainees = 0;
    let totalSessions = 0;
    const activeCohortIds = new Set<string>();
    for (const c of cohorts) {
      for (const d of c.dates) {
        if (d.startsWith(monthPrefix)) {
          totalTrainees += c.trainees;
          totalSessions += 1;
          activeCohortIds.add(c.id);
        }
      }
    }
    const monthConflicts = conflicts.filter((cf) => cf.date.startsWith(monthPrefix));
    return {
      totalTrainees,
      totalSessions,
      cohortCount: activeCohortIds.size,
      conflictCount: monthConflicts.length,
    };
  }, [cohorts, conflicts, monthPrefix]);

  const conflictCohortDates = useMemo(() => {
    const set = new Set<string>();
    for (const cf of conflicts) {
      if (cf.severity === 'error' || cf.type === 'understaffed') {
        set.add(`${cf.cohortId}|${cf.date}`);
      }
    }
    return set;
  }, [conflicts]);

  const renderCohortChip = (c: Cohort, date: string, compact = false) => {
    const subTeamId = c.dayOverrides?.[date];
    const effectiveTeamId = subTeamId ?? c.teamId;
    const team = effectiveTeamId ? teamMap.get(effectiveTeamId) : undefined;
    const palette = getTeamPalette(team?.color);
    const hasIssue = conflictCohortDates.has(`${c.id}|${date}`);
    const isDimmed = teamFilter !== 'ALL' && effectiveTeamId !== teamFilter;

    // Determine day index within cohort (e.g. 3/10)
    const dayIdx = c.dates.indexOf(date) + 1;
    const totalLen = c.dates.length;

    return (
      <button
        key={c.id}
        type="button"
        onClick={() => onEditCohort(c)}
        className={`group relative w-full rounded-lg border text-left transition-all hover:shadow-sm ${
          hasIssue
            ? 'border-red-300 bg-red-50/90 ring-1 ring-red-200'
            : team
              ? `${palette.border} ${palette.bgSoft} hover:opacity-95`
              : 'border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100'
        } ${isDimmed ? 'opacity-25' : 'opacity-100'} ${compact ? 'p-1.5' : 'p-2.5'}`}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex flex-wrap items-center gap-1">
            {team ? (
              <span
                className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold leading-none ${palette.badge}`}
              >
                {team.name}
                {subTeamId && '·대체'}
              </span>
            ) : (
              <span className="inline-flex items-center rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                미배정
              </span>
            )}
            <span
              className={`inline-flex items-center rounded border px-1 py-0.5 text-[10px] font-bold leading-none ${getCategoryChipStyle(
                c.category,
              )}`}
            >
              {c.category}
            </span>
            {c.isMergedTaxi && (
              <span className="rounded bg-orange-500/15 px-1 py-0.5 text-[9px] font-bold text-orange-800">
                합반
              </span>
            )}
          </div>
          <div className="flex items-center gap-0.5">
            {hasIssue && <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />}
            {c.locked && <Lock className="h-3 w-3 shrink-0 text-amber-600" />}
          </div>
        </div>

        <div className="mt-1 flex items-baseline justify-between gap-1">
          <span className="truncate text-[11px] font-semibold text-slate-800" title={c.label}>
            {c.label}
          </span>
          {c.trainees > 0 && (
            <span className="shrink-0 text-[10px] font-medium text-slate-500">{c.trainees}명</span>
          )}
        </div>

        {totalLen > 1 && (
          <div className="mt-0.5 text-[10px] text-slate-400">
            {dayIdx}/{totalLen}일차
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      {/* Month Selector + Quick Action Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* 1~12 Month Pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const active = m === selectedMonth;
              const mPrefix = `${year}-${String(m).padStart(2, '0')}`;
              const hasErr = conflicts.some((cf) => cf.severity === 'error' && cf.date.startsWith(mPrefix));
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onSelectMonth(m);
                    setSelectedMobileWeekIdx(0);
                  }}
                  className={`relative shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold transition sm:px-3 ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}월
                  {hasErr && (
                    <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAddCohort(`${year}-${String(selectedMonth).padStart(2, '0')}-01`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              일정 추가
            </button>
            <button
              type="button"
              onClick={() => onAutoAssignMonth(selectedMonth)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
            >
              <RefreshCw className="h-3 w-3" />
              {selectedMonth}월 재배정
            </button>
            <button
              type="button"
              onClick={onAutoAssignAll}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
            >
              <Sparkles className="h-3 w-3" />
              전체 재배정
            </button>
            <button
              type="button"
              onClick={() => onExportMonthExcel(selectedMonth)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{selectedMonth}월 엑셀</span>
              <span className="sm:hidden">엑셀</span>
            </button>
          </div>
        </div>

        {/* Sub-bar: Month stats + Team filter pills */}
        <div className="mt-3 flex flex-col gap-2.5 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1 font-bold text-slate-900">
              <CalendarDays className="h-4 w-4 text-blue-600" />
              {year}년 {selectedMonth}월
            </span>
            <span className="text-slate-300">|</span>
            <span>
              계획 인원 <strong className="text-slate-900">{monthSummary.totalTrainees.toLocaleString()}명</strong>
            </span>
            <span className="text-slate-300">|</span>
            <span>
              진행 과정 <strong className="text-slate-900">{monthSummary.cohortCount}개 기수</strong>
            </span>
            {monthSummary.conflictCount > 0 && (
              <>
                <span className="text-slate-300">|</span>
                <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  주의/충돌 {monthSummary.conflictCount}건
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-400">팀 강조:</span>
            <button
              type="button"
              onClick={() => setTeamFilter('ALL')}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                teamFilter === 'ALL'
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              전체
            </button>
            {teams.map((t) => {
              const pal = getTeamPalette(t.color);
              const active = teamFilter === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTeamFilter(active ? 'ALL' : t.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                    active ? pal.badge : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-white' : pal.dot}`} />
                  {t.name}
                </button>
              );
            })}

            {/* Desktop view switch: 한눈에 간략표 (default) vs 상세 보드 */}
            <div className="ml-2 hidden items-center rounded-lg bg-slate-100 p-0.5 md:flex">
              <button
                type="button"
                onClick={() => setDesktopMode('compact')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  desktopMode === 'compact' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> 한눈에 간략표
              </button>
              <button
                type="button"
                onClick={() => setDesktopMode('detail')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  desktopMode === 'detail' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> 상세 보드
              </button>
            </div>

            {/* Mobile view switch */}
            <div className="ml-auto flex items-center rounded-lg bg-slate-100 p-0.5 md:hidden">
              <button
                type="button"
                onClick={() => setMobileMode('cards')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                  mobileMode === 'cards' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                <List className="inline h-3.5 w-3.5" /> 카드
              </button>
              <button
                type="button"
                onClick={() => setMobileMode('compact')}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
                  mobileMode === 'compact' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                <Table2 className="inline h-3.5 w-3.5" /> 간략표
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE CARD VIEW (< md when mobileMode === 'cards') */}
      {mobileMode === 'cards' && (
        <div className="space-y-3 md:hidden">
          {/* Week switcher pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {weeks.map((w, idx) => (
              <button
                key={w.monday}
                type="button"
                onClick={() => setSelectedMobileWeekIdx(idx)}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  safeMobileWeekIdx === idx
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {idx + 1}주차 ({Number(w.weekdays[0].slice(5, 7))}/{Number(w.weekdays[0].slice(8, 10))}~)
              </button>
            ))}
          </div>

          {weeks[safeMobileWeekIdx] && (
            <div className="space-y-2.5">
              {/* Mobile Week Quick Actions */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 px-3 py-2">
                <span className="text-xs font-bold text-slate-700">
                  {safeMobileWeekIdx + 1}주차 관리
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setLeaveModalWeek({
                        week: weeks[safeMobileWeekIdx],
                        label: `${selectedMonth}월 ${safeMobileWeekIdx + 1}주차`,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900 shadow-sm"
                  >
                    <UserMinus className="h-3 w-3" /> 근태·메모
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAutoAssignFromDate(
                        weeks[safeMobileWeekIdx].monday,
                        `${selectedMonth}월 ${safeMobileWeekIdx + 1}주차 이후`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 shadow-sm"
                  >
                    <RefreshCw className="h-3 w-3" /> 이후 재배정
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLockWeek(weeks[safeMobileWeekIdx].allDates, true)}
                    className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-amber-700 shadow-sm"
                  >
                    <Lock className="inline h-3 w-3" /> 잠금
                  </button>
                </div>
              </div>

              {weeks[safeMobileWeekIdx].allDates.map((d) => {
                const dow = getDayOfWeek(d);
                const isWknd = dow === 0 || dow === 6;
                const dayCohorts = ROOMS.flatMap((r) => cellIndex.get(`${r}|${d}`) ?? []);
                const holiday = holidays[d];
                const dayLeaves = leavesByDate.get(d) ?? [];
                // Skip empty weekend days on mobile for cleanliness
                if (isWknd && dayCohorts.length === 0 && !holiday) return null;

                return (
                  <div
                    key={d}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
                  >
                    <div
                      className={`flex items-center justify-between gap-2 border-b px-3.5 py-2 ${
                        holiday
                          ? 'border-rose-100 bg-rose-50/70'
                          : isWknd
                            ? 'border-indigo-100 bg-indigo-50/70'
                            : 'border-slate-100 bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setMemoModalDate(d)}
                        className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-left"
                        title="클릭하여 날짜 옆 메모 입력/수정"
                      >
                        <span
                          className={`text-sm font-bold ${
                            holiday || dow === 0
                              ? 'text-rose-600'
                              : dow === 6
                                ? 'text-blue-600'
                                : 'text-slate-900'
                          }`}
                        >
                          {Number(d.slice(5, 7))}월 {Number(d.slice(8, 10))}일 ({getWeekdayName(dow)})
                        </span>
                        {holiday && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            {holiday}
                          </span>
                        )}
                        {dailyNotes[d]?.trim() ? (
                          <span className="truncate rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            {dailyNotes[d]}
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-400">+메모</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddCohort(d)}
                        className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200"
                      >
                        + 추가
                      </button>
                    </div>

                    {dayLeaves.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 border-b border-amber-100 bg-amber-50/60 px-3.5 py-1.5 text-[11px] text-amber-800">
                        <UserMinus className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-semibold">근태:</span>
                        {dayLeaves.map((lv, i) => (
                          <span key={i} className="rounded bg-white/80 px-1.5 py-0.5 text-[10px]">
                            {lv.teamName} {lv.memberName}({lv.type})
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2 p-3">
                      {dayCohorts.length === 0 ? (
                        <p className="py-2 text-center text-xs text-slate-400">배정된 교육 없음</p>
                      ) : (
                        dayCohorts.map((c) => {
                          const rMeta = getRoomMeta(c.room);
                          return (
                            <div key={c.id} className="flex items-stretch gap-2">
                              <div
                                className={`flex w-16 shrink-0 flex-col items-center justify-center rounded-lg border px-1 text-center ${rMeta.accent}`}
                              >
                                <span className="text-[11px] font-bold">{rMeta.short}</span>
                                <span className="text-[9px] opacity-80">{rMeta.sub}</span>
                              </div>
                              <div className="min-w-0 flex-1">{renderCohortChip(c, d, false)}</div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* COMPACT 1-SCREEN PHOTO-STYLE SHEET (Desktop default + Mobile when 'compact') */}
      <div
        className={`${
          mobileMode === 'compact'
            ? desktopMode === 'compact'
              ? 'block'
              : 'block md:hidden'
            : desktopMode === 'compact'
              ? 'hidden md:block'
              : 'hidden'
        }`}
      >
        <CompactMonthSheet
          year={year}
          selectedMonth={selectedMonth}
          onSelectMonth={onSelectMonth}
          cohorts={cohorts}
          teams={teams}
          leaves={leaves}
          holidays={holidays}
          weeklyNotes={weeklyNotes}
          dailyNotes={dailyNotes}
          conflicts={conflicts}
          teamFilter={teamFilter}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onEditCohort={onEditCohort}
          onAddCohort={(d, r) => onAddCohort(d, r)}
          onOpenWeekLeaveMemo={(week, label) => setLeaveModalWeek({ week, label })}
          onEditDateMemo={(d) => setMemoModalDate(d)}
          onAutoAssignFromDate={onAutoAssignFromDate}
          onToggleLockWeek={onToggleLockWeek}
        />
      </div>

      {/* DESKTOP DETAILED BOARD (shown on md+ when desktopMode === 'detail') */}
      <div className={`${desktopMode === 'detail' ? 'hidden md:block' : 'hidden'} space-y-4`}>
        {weeks.map((week, wIdx) => {
          const weekendCohorts = ROOMS.flatMap((r) => [
            ...(cellIndex.get(`${r}|${week.saturday}`) ?? []),
            ...(cellIndex.get(`${r}|${week.sunday}`) ?? []),
          ]);
          const uniqueWeekendCohorts = Array.from(
            new Map(weekendCohorts.map((c) => [c.id, c])).values(),
          );
          const weekCohortList = ROOMS.flatMap((r) =>
            week.allDates.flatMap((d) => cellIndex.get(`${r}|${d}`) ?? []),
          );
          const allLocked =
            weekCohortList.length > 0 && weekCohortList.every((c) => c.locked);

          return (
            <div
              key={week.monday}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              {/* Week Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-800 px-4 py-2.5 text-white">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-bold">
                    {selectedMonth}월 {wIdx + 1}주차
                  </span>
                  <span className="text-xs font-medium text-slate-200">
                    {Number(week.weekdays[0].slice(5, 7))}/{Number(week.weekdays[0].slice(8, 10))}(월) ~{' '}
                    {Number(week.weekdays[4].slice(5, 7))}/{Number(week.weekdays[4].slice(8, 10))}(금)
                  </span>
                  {uniqueWeekendCohorts.length > 0 && (
                    <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-200 ring-1 ring-amber-400/40">
                      주말 택경 {uniqueWeekendCohorts.length}개반
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onAutoAssignFromDate(
                        week.monday,
                        `${selectedMonth}월 ${wIdx + 1}주차(${week.monday}) 이후`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/20"
                    title="이 주 이전은 그대로 두고, 이 주부터 연말까지 균등 재배정합니다"
                  >
                    <RefreshCw className="h-3 w-3" />
                    이 주부터 이후 재배정
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLockWeek(week.allDates, !allLocked)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      allLocked
                        ? 'bg-amber-400 text-slate-900 hover:bg-amber-300'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {allLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    {allLocked ? '주차 잠금됨' : '주차 잠금'}
                  </button>
                </div>
              </div>

              {/* Scrollable Grid */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] table-fixed border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90">
                      <th className="w-28 border-r border-slate-200 px-3 py-2 text-left text-xs font-bold text-slate-600">
                        강의실 / 팀
                      </th>
                      {week.weekdays.map((d) => {
                        const dayMonth = Number(d.slice(5, 7));
                        const dayNum = Number(d.slice(8, 10));
                        const dowName = getWeekdayName(getDayOfWeek(d));
                        const holiday = holidays[d];
                        const memo = dailyNotes[d]?.trim() ?? '';
                        const dayLeaves = leavesByDate.get(d) ?? [];
                        const isOtherMonth = dayMonth !== selectedMonth;

                        return (
                          <th
                            key={d}
                            onClick={() => setMemoModalDate(d)}
                            className={`group/dth cursor-pointer border-r border-slate-200 px-2.5 py-2 text-left align-top transition last:border-r-0 hover:bg-amber-50/60 ${
                              holiday
                                ? 'bg-rose-50/70'
                                : isOtherMonth
                                  ? 'bg-slate-100/70'
                                  : ''
                            }`}
                            title={memo ? `메모: ${memo} (클릭하여 수정)` : '클릭하여 날짜 옆 메모 입력'}
                          >
                            <div className="flex flex-wrap items-center gap-1">
                              <span
                                className={`text-xs font-bold ${
                                  holiday
                                    ? 'text-rose-600'
                                    : isOtherMonth
                                      ? 'text-slate-400'
                                      : 'text-slate-800'
                                }`}
                              >
                                {isOtherMonth ? `${dayMonth}/${dayNum}` : `${dayNum}일`} ({dowName})
                              </span>
                              {holiday && (
                                <span className="truncate rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                  {holiday}
                                </span>
                              )}
                              {memo ? (
                                <span className="truncate rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                  {memo}
                                </span>
                              ) : (
                                <span className="ml-auto hidden text-[10px] font-medium text-slate-400 group-hover/dth:inline">
                                  +메모
                                </span>
                              )}
                            </div>
                            {dayLeaves.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {dayLeaves.map((lv, idx) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900"
                                  >
                                    <UserMinus className="h-2.5 w-2.5" />
                                    {lv.teamName} {lv.memberName}
                                  </span>
                                ))}
                              </div>
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {ROOMS.map((room) => {
                      const rMeta = getRoomMeta(room);
                      // Collect unique teams active in this room this week for left column summary (like 26년 샘플 "3>1")
                      const weekTeams: Team[] = [];
                      for (const d of week.weekdays) {
                        const list = cellIndex.get(`${room}|${d}`) ?? [];
                        for (const c of list) {
                          const tid = c.dayOverrides?.[d] ?? c.teamId;
                          const tm = tid ? teamMap.get(tid) : undefined;
                          if (tm && weekTeams[weekTeams.length - 1]?.id !== tm.id) {
                            weekTeams.push(tm);
                          }
                        }
                      }

                      const isMergedRow = room === '1강의실' || room === '2강의실';

                      return (
                        <tr key={room} className="group/row hover:bg-slate-50/40">
                          {/* Room & Weekly Team Summary Column */}
                          <td
                            className={`border-r border-slate-200 px-2.5 py-2 align-top ${
                              isMergedRow
                                ? 'border-l-4 border-l-orange-400 bg-orange-50/20'
                                : room === '관제동'
                                  ? 'border-l-4 border-l-indigo-500 bg-indigo-50/20'
                                  : 'bg-slate-50/40'
                            }`}
                          >
                            <div className="text-xs font-extrabold text-slate-800">{rMeta.short}</div>
                            <div className="text-[10px] font-medium text-slate-500">{rMeta.sub}</div>
                            {weekTeams.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                {weekTeams.map((tm, i) => {
                                  const pal = getTeamPalette(tm.color);
                                  return (
                                    <React.Fragment key={`${tm.id}-${i}`}>
                                      {i > 0 && <span className="text-[10px] text-slate-400">→</span>}
                                      <span
                                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${pal.badge}`}
                                      >
                                        {tm.name}
                                      </span>
                                    </React.Fragment>
                                  );
                                })}
                              </div>
                            )}
                          </td>

                          {/* Mon..Fri Cells */}
                          {week.weekdays.map((d) => {
                            const items = cellIndex.get(`${room}|${d}`) ?? [];
                            const isOtherMonth = Number(d.slice(5, 7)) !== selectedMonth;

                            return (
                              <td
                                key={d}
                                className={`border-r border-slate-200 p-1.5 align-top last:border-r-0 ${
                                  isOtherMonth ? 'bg-slate-50/60' : ''
                                }`}
                              >
                                {items.length > 0 ? (
                                  <div className="space-y-1">
                                    {items.map((c) => renderCohortChip(c, d, true))}
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onAddCohort(d, room)}
                                    className="flex h-12 w-full items-center justify-center rounded-lg border border-transparent text-transparent transition hover:border-dashed hover:border-slate-300 hover:bg-slate-50 hover:text-slate-400"
                                    title={`${d} ${room} 일정 추가`}
                                  >
                                    <Plus className="h-4 w-4" />
                                  </button>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Weekend (Sat~Sun) Strip when weekend courses exist */}
              {uniqueWeekendCohorts.length > 0 && (
                <div className="border-t border-indigo-200 bg-indigo-50/50 px-4 py-2.5">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-indigo-900">
                    <span>
                      주말 과정 ({Number(week.saturday.slice(5, 7))}/{Number(week.saturday.slice(8, 10))} 토 ~{' '}
                      {Number(week.sunday.slice(5, 7))}/{Number(week.sunday.slice(8, 10))} 일)
                    </span>
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                      1·2강의실 합반 순환
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {uniqueWeekendCohorts.map((c) => (
                      <div key={c.id} className="flex items-center gap-2">
                        <span className="shrink-0 rounded bg-white px-2 py-1 text-[11px] font-bold text-indigo-800 ring-1 ring-indigo-200">
                          {c.room}
                        </span>
                        <div className="min-w-0 flex-1">{renderCohortChip(c, c.dates[0], true)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Quick Leave & Weekly/Daily Memo Modal */}
      {leaveModalWeek && (
        <QuickLeaveMemoModal
          week={leaveModalWeek.week}
          monthLabel={leaveModalWeek.label}
          teams={teams}
          leaves={leaves}
          weeklyNote={weeklyNotes[leaveModalWeek.week.monday] ?? ''}
          dailyNotes={dailyNotes}
          onClose={() => setLeaveModalWeek(null)}
          onAddLeave={onAddLeave}
          onUpdateLeave={onUpdateLeave}
          onDeleteLeave={onDeleteLeave}
          onSaveNotes={onSaveNotes}
        />
      )}

      {/* Quick Single-Date Memo Modal (shown next to the date!) */}
      {memoModalDate && (
        <QuickDateMemoModal
          date={memoModalDate}
          initialMemo={dailyNotes[memoModalDate] ?? ''}
          holidayName={holidays[memoModalDate]}
          onClose={() => setMemoModalDate(null)}
          onSave={onSaveSingleDateMemo}
        />
      )}
    </div>
  );
};
