import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bus,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Cohort,
  ConflictItem,
  ScheduleSettings,
  Team,
  TeamFairnessStats,
} from '../types/schedule';
import { getCategoryChipStyle, getTeamPalette } from '../utils/themeUtils';
import { computePeriodProgress, PeriodMode } from '../utils/periodStats';
import { exportPeriodStatsToExcel } from '../utils/excelService';
import { formatDateISO } from '../utils/dateUtils';
import { getDislikedCategories } from '../engine/scheduler';

interface AnnualOverviewViewProps {
  year: number;
  cohorts: Cohort[];
  teams: Team[];
  settings: ScheduleSettings;
  stats: TeamFairnessStats[];
  conflicts: ConflictItem[];
  onJumpToMonth: (month: number) => void;
  onEditCohortById: (cohortId: string) => void;
  onAutoAssignAll: () => void;
  onExportFullExcel: () => void;
}

export const AnnualOverviewView: React.FC<AnnualOverviewViewProps> = ({
  year,
  cohorts,
  teams,
  settings,
  stats,
  conflicts,
  onJumpToMonth,
  onEditCohortById,
  onAutoAssignAll,
  onExportFullExcel,
}) => {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const dislikedCategories = useMemo(() => getDislikedCategories(settings), [settings]);

  // Default cutoff date: today if inside `year`, otherwise June 30 of `year`
  const defaultCutoff = useMemo(() => {
    const now = new Date();
    if (now.getFullYear() === year) {
      return formatDateISO(year, now.getMonth() + 1, now.getDate());
    }
    return `${year}-06-30`;
  }, [year]);

  const [periodMode, setPeriodMode] = useState<PeriodMode>('cutoff');
  const [cutoffDate, setCutoffDate] = useState<string>(defaultCutoff);
  const [rangeStart, setRangeStart] = useState<string>(`${year}-01-01`);
  const [rangeEnd, setRangeEnd] = useState<string>(defaultCutoff);

  const effectiveStart = periodMode === 'cutoff' ? `${year}-01-01` : rangeStart;
  const effectiveEnd = periodMode === 'cutoff' ? cutoffDate : rangeEnd;

  const periodStats = useMemo(
    () =>
      computePeriodProgress(
        cohorts,
        teams,
        periodMode,
        effectiveStart,
        effectiveEnd,
        dislikedCategories,
      ),
    [cohorts, teams, periodMode, effectiveStart, effectiveEnd, dislikedCategories],
  );

  const applyPreset = (
    nextMode: PeriodMode,
    start: string,
    end: string,
  ) => {
    setPeriodMode(nextMode);
    if (nextMode === 'cutoff') {
      setCutoffDate(end);
    } else {
      setRangeStart(start);
      setRangeEnd(end);
    }
  };

  const periodTeamDays = periodStats.byTeam.map((t) => t.periodDays);
  const periodTeamSpread =
    periodTeamDays.length > 0
      ? Math.max(...periodTeamDays) - Math.min(...periodTeamDays)
      : 0;

  const totalTrainees = cohorts.reduce((sum, c) => sum + c.trainees * c.dates.length, 0);
  const totalBusCohorts = cohorts.filter((c) => c.category === '버신10' || c.category === '버신5').length;
  const totalMergedCohorts = cohorts.filter((c) => c.isMergedTaxi).length;
  const totalWeekendCohorts = cohorts.filter((c) => c.isWeekend).length;

  const maxDays = Math.max(...stats.map((s) => s.totalDays), 1);
  const minDays = stats.length > 0 ? Math.min(...stats.map((s) => s.totalDays)) : 0;
  const maxBus = Math.max(...stats.map((s) => s.busCohorts), 1);
  const minBus = stats.length > 0 ? Math.min(...stats.map((s) => s.busCohorts)) : 0;
  const maxMerged = Math.max(...stats.map((s) => s.mergedTaxiCohorts), 1);
  const minMerged = stats.length > 0 ? Math.min(...stats.map((s) => s.mergedTaxiCohorts)) : 0;
  const maxWeekend = Math.max(...stats.map((s) => s.weekendCohorts), 1);
  const minWeekend = stats.length > 0 ? Math.min(...stats.map((s) => s.weekendCohorts)) : 0;
  const maxDisliked = Math.max(...stats.map((s) => s.dislikedDays), 1);
  const minDisliked = stats.length > 0 ? Math.min(...stats.map((s) => s.dislikedDays)) : 0;
  const totalDislikedDays = stats.reduce((sum, s) => sum + s.dislikedDays, 0);

  const errorCount = conflicts.filter((c) => c.severity === 'error').length;
  const warningCount = conflicts.filter((c) => c.severity === 'warning').length;

  return (
    <div className="space-y-5">
      {/* Period Progress & Statistics Panel */}
      <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                기간별 교육 진행률 및 실적 통계
              </h2>
              <p className="text-xs text-slate-500">
                기준일까지의 누적 진행률 또는 원하는 기간(시작일~종료일)의 과정별·팀별 실적을 실시간으로 집계합니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => exportPeriodStatsToExcel(year, periodStats)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            기간 통계 엑셀 다운로드
          </button>
        </div>

        {/* Mode Tabs + Date Pickers + Quick Presets */}
        <div className="mt-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setPeriodMode('cutoff')}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                  periodMode === 'cutoff'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                기준일 누적 진행률
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('range')}
                className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                  periodMode === 'range'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                기간 지정 (시작~종료)
              </button>
            </div>

            {periodMode === 'cutoff' ? (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-slate-600">기준일:</span>
                <input
                  type="date"
                  value={cutoffDate}
                  onChange={(e) => setCutoffDate(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <span className="text-[11px] text-slate-400">
                  ({year}-01-01 ~ {cutoffDate})
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => {
                    setRangeStart(e.target.value);
                    if (rangeEnd < e.target.value) setRangeEnd(e.target.value);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <span className="text-xs font-bold text-slate-400">~</span>
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Quick Period Presets */}
          <div className="flex flex-wrap items-center gap-1">
            {[
              {
                label: '오늘 기준',
                onClick: () => {
                  const now = new Date();
                  const dt = formatDateISO(
                    year,
                    now.getFullYear() === year ? now.getMonth() + 1 : 6,
                    now.getFullYear() === year ? now.getDate() : 30,
                  );
                  applyPreset('cutoff', `${year}-01-01`, dt);
                },
              },
              {
                label: '1분기',
                onClick: () => applyPreset('range', `${year}-01-01`, `${year}-03-31`),
              },
              {
                label: '2분기',
                onClick: () => applyPreset('range', `${year}-04-01`, `${year}-06-30`),
              },
              {
                label: '3분기',
                onClick: () => applyPreset('range', `${year}-07-01`, `${year}-09-30`),
              },
              {
                label: '4분기',
                onClick: () => applyPreset('range', `${year}-10-01`, `${year}-12-31`),
              },
              {
                label: '상반기',
                onClick: () => applyPreset('range', `${year}-01-01`, `${year}-06-30`),
              },
              {
                label: '하반기',
                onClick: () => applyPreset('range', `${year}-07-01`, `${year}-12-31`),
              },
              {
                label: '연간 전체',
                onClick: () => applyPreset('cutoff', `${year}-01-01`, `${year}-12-31`),
              },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={p.onClick}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Period KPI Progress Cards */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-blue-800">
              <span>{periodMode === 'cutoff' ? '누적 교육일수 진행률' : '기간 내 교육일수 비중'}</span>
              <CalendarClock className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-blue-900">
                {periodStats.daysProgressPct}%
              </span>
              <span className="text-xs font-bold text-slate-600">
                {periodStats.periodDays.toLocaleString()} / {periodStats.annualTotalDays.toLocaleString()}일
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${Math.min(100, periodStats.daysProgressPct)}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              {periodMode === 'cutoff'
                ? `잔여 ${periodStats.remainingDays.toLocaleString()}일`
                : `연간 전체 대비 ${periodStats.daysProgressPct}%`}
            </div>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800">
              <span>{periodMode === 'cutoff' ? '누적 교육인원 진행률' : '기간 내 교육인원'}</span>
              <Users className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-emerald-900">
                {periodStats.traineesProgressPct}%
              </span>
              <span className="text-xs font-bold text-slate-600">
                {periodStats.periodTrainees.toLocaleString()}명
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${Math.min(100, periodStats.traineesProgressPct)}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              연간 {periodStats.annualTotalTrainees.toLocaleString()}명 중 잔여{' '}
              {periodStats.remainingTrainees.toLocaleString()}명
            </div>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-indigo-800">
              <span>완료 / 진행중 기수</span>
              <Bus className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-indigo-900">
                {periodStats.completedCohorts}
                <span className="text-sm font-bold">기</span>
              </span>
              {periodStats.inProgressCohorts > 0 && (
                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                  진행중 {periodStats.inProgressCohorts}기
                </span>
              )}
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${Math.min(100, periodStats.cohortsProgressPct)}%` }}
              />
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500">
              전체 {periodStats.annualTotalCohorts}기 중 완료 {periodStats.cohortsProgressPct}%
            </div>
          </div>

          <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-amber-900">
              <span>선택 기간 팀 배정 균형</span>
              <Award className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-amber-900">
                편차 {periodTeamSpread}일
              </span>
            </div>
            <div className="mt-2 text-xs font-semibold text-slate-700">
              팀별 {periodTeamDays.length > 0 ? Math.min(...periodTeamDays) : 0}~
              {periodTeamDays.length > 0 ? Math.max(...periodTeamDays) : 0}일 투입
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              조회 기간: {periodStats.startDate} ~ {periodStats.endDate}
            </div>
          </div>
        </div>

        {/* Course & Team Breakdown Tables for the Selected Period */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Course Breakdown */}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-800">
              과정별 진행 실적 ({periodStats.startDate} ~ {periodStats.endDate})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] text-slate-500">
                    <th className="px-2.5 py-1.5 text-left font-bold">과정</th>
                    <th className="px-2 py-1.5 text-right font-bold">실적/연간(일)</th>
                    <th className="px-2 py-1.5 text-center font-bold">진행률</th>
                    <th className="px-2 py-1.5 text-right font-bold">인원(명)</th>
                    <th className="px-2.5 py-1.5 text-right font-bold">기수</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periodStats.byCategory.map((row) => (
                    <React.Fragment key={row.category}>
                      <tr className="hover:bg-slate-50">
                        <td className="px-2.5 py-1.5">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-extrabold ${getCategoryChipStyle(
                              row.category,
                            )}`}
                          >
                            {row.category}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-800">
                          <strong>{row.periodDays}</strong>
                          <span className="text-slate-400"> / {row.annualDays}</span>
                        </td>
                        <td className="px-2 py-1.5">
                          <div className="flex items-center justify-center gap-1.5">
                            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${Math.min(100, row.progressPct)}%` }}
                              />
                            </div>
                            <span className="w-10 text-right text-[11px] font-bold tabular-nums text-blue-700">
                              {row.progressPct}%
                            </span>
                          </div>
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-700">
                          {row.periodTrainees.toLocaleString()}
                        </td>
                        <td className="px-2.5 py-1.5 text-right tabular-nums text-slate-600">
                          {row.completedCohorts}
                          {row.activeCohorts > 0 && (
                            <span className="text-[10px] text-indigo-600">+{row.activeCohorts}</span>
                          )}
                          <span className="text-slate-400">/{row.annualCohorts}</span>
                        </td>
                      </tr>
                      {row.category === '법정' &&
                        periodStats.legalBreakdown.map((sub) => (
                          <tr key={`legal-${sub.subType}`} className="bg-rose-50/35 hover:bg-rose-50/70">
                            <td className="py-1 pr-2 pl-5 text-[11px] font-bold text-rose-800">
                              └ 법정({sub.subType})
                            </td>
                            <td className="px-2 py-1 text-right text-[11px] tabular-nums text-rose-900">
                              <strong>{sub.periodDays}</strong>
                              <span className="text-slate-400"> / {sub.annualDays}</span>
                            </td>
                            <td className="px-2 py-1">
                              <div className="flex items-center justify-center gap-1.5">
                                <div className="h-1.5 w-14 overflow-hidden rounded-full bg-rose-100">
                                  <div
                                    className="h-full rounded-full bg-rose-500"
                                    style={{ width: `${Math.min(100, sub.progressPct)}%` }}
                                  />
                                </div>
                                <span className="w-10 text-right text-[10px] font-bold tabular-nums text-rose-700">
                                  {sub.progressPct}%
                                </span>
                              </div>
                            </td>
                            <td className="px-2 py-1 text-right text-[11px] tabular-nums text-slate-600">
                              {sub.periodTrainees.toLocaleString()}
                            </td>
                            <td className="px-2.5 py-1 text-right text-[11px] tabular-nums text-slate-500">
                              {sub.completedCohorts}
                              {sub.activeCohorts > 0 && (
                                <span className="text-[10px] text-indigo-600">+{sub.activeCohorts}</span>
                              )}
                              <span className="text-slate-400">/{sub.annualCohorts}</span>
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Team Breakdown */}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-800">
              팀별 기간 세부 실적 ({periodStats.startDate} ~ {periodStats.endDate})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] text-slate-500">
                    <th className="px-2 py-1.5 text-left font-bold">팀</th>
                    <th className="px-1.5 py-1.5 text-right font-bold">일수</th>
                    <th className="px-1.5 py-1.5 text-right font-bold">버스</th>
                    <th className="px-1.5 py-1.5 text-right font-bold">합반</th>
                    <th className="px-1.5 py-1.5 text-right font-bold">주말</th>
                    <th className="px-1.5 py-1.5 text-right font-bold text-rose-700">법정</th>
                    <th className="px-1.5 py-1.5 text-right font-bold text-amber-700">일기</th>
                    <th className="px-1.5 py-1.5 text-right font-bold text-rose-800">기피계</th>
                    <th className="px-2 py-1.5 text-right font-bold">인원</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periodStats.byTeam.map((row) => {
                    const pal = getTeamPalette(row.color);
                    return (
                      <tr key={row.teamId} className="hover:bg-slate-50">
                        <td className="px-2 py-1.5">
                          <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-bold ${pal.badge}`}>
                            {row.teamName}
                          </span>
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-extrabold tabular-nums text-slate-900">
                          {row.periodDays}일
                        </td>
                        <td className="px-1.5 py-1.5 text-right tabular-nums text-indigo-700">
                          {row.busDays}({row.busCohorts}기)
                        </td>
                        <td className="px-1.5 py-1.5 text-right tabular-nums text-orange-700">
                          {row.mergedTaxiDays}일
                        </td>
                        <td className="px-1.5 py-1.5 text-right tabular-nums text-emerald-700">
                          {row.weekendDays}일
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-semibold tabular-nums text-rose-700">
                          {row.beopjeongDays}일
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-semibold tabular-nums text-amber-700">
                          {row.ilgiDays}일
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-extrabold tabular-nums text-rose-800 bg-rose-50/50">
                          {row.dislikedDays}일
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-700">
                          {row.periodTrainees.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>연간 총 교육인원</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {totalTrainees.toLocaleString()}
            <span className="ml-1 text-xs font-medium text-slate-500">명</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">총 {cohorts.length}개 기수</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>버스양성 기수</span>
            <Bus className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {totalBusCohorts}
            <span className="ml-1 text-xs font-medium text-slate-500">기</span>
          </div>
          <div className="mt-1 text-[11px] text-indigo-600 font-medium">
            팀 편차 {maxBus - minBus}기 ({minBus}~{maxBus}기)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>1·2강의실 합반</span>
            <Award className="h-4 w-4 text-orange-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {totalMergedCohorts}
            <span className="ml-1 text-xs font-medium text-slate-500">회</span>
          </div>
          <div className="mt-1 text-[11px] text-orange-600 font-medium">
            팀 편차 {maxMerged - minMerged}회 ({minMerged}~{maxMerged}회)
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>주말(택경) 배정</span>
            <CalendarRange className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {totalWeekendCohorts}
            <span className="ml-1 text-xs font-medium text-slate-500">반</span>
          </div>
          <div className="mt-1 text-[11px] text-emerald-600 font-medium">
            팀 편차 {maxWeekend - minWeekend}회 ({minWeekend}~{maxWeekend}회)
          </div>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-rose-700">
            <span>기피교육 ({dislikedCategories.join('·') || '없음'})</span>
            <AlertTriangle className="h-4 w-4 text-rose-500" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-rose-900">
            {totalDislikedDays}
            <span className="ml-1 text-xs font-medium text-rose-600">일</span>
          </div>
          <div className="mt-1 text-[11px] font-medium text-rose-700">
            팀 편차 {maxDisliked - minDisliked}일 ({minDisliked}~{maxDisliked}일)
          </div>
        </div>

        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>배정 건전성</span>
            {errorCount === 0 && warningCount === 0 ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-500" />
            )}
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-slate-900">
            {errorCount === 0 && warningCount === 0 ? (
              <span className="text-emerald-600">정상</span>
            ) : (
              <span className="text-red-600">{conflicts.length}건</span>
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            오류 {errorCount} · 경고 {warningCount}
          </div>
        </div>
      </div>

      {/* Team Fairness Comparison Bars */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {year}년 팀별 공정 배정 현황
            </h2>
            <p className="text-xs text-slate-500">
              연간 교육 일수(편차 {maxDays - minDays}일), 버스양성, 택시 합반, 주말 배정의 균형을 한눈에 비교합니다.
            </p>
          </div>
          <div className="flex items-center gap-2">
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
              onClick={onExportFullExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              연간 전체 엑셀 다운로드
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {stats.map((st) => {
            const team = teamMap.get(st.teamId);
            const pal = getTeamPalette(team?.color);
            return (
              <div
                key={st.teamId}
                className={`rounded-xl border p-3.5 ${pal.border} ${pal.bgSoft}`}
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${pal.badge}`}>
                      {st.teamName}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      활동 {st.activeMemberCount}명
                    </span>
                  </div>
                  {st.understaffedCount > 0 && (
                    <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                      부족 {st.understaffedCount}일
                    </span>
                  )}
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <div className="mb-0.5 flex justify-between">
                      <span className="text-slate-600">총 교육일수</span>
                      <strong className="text-slate-900">{st.totalDays}일</strong>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                      <div
                        className={`h-full rounded-full ${pal.bar}`}
                        style={{ width: `${Math.round((st.totalDays / maxDays) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-0.5 flex justify-between">
                      <span className="text-slate-600">버스양성</span>
                      <strong className="text-indigo-800">
                        {st.busCohorts}기 ({st.busDays}일)
                      </strong>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                      <div
                        className="h-full rounded-full bg-indigo-500"
                        style={{ width: `${Math.round((st.busCohorts / maxBus) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <div className="rounded-lg bg-white/80 px-2 py-1.5 text-center">
                      <div className="text-[10px] text-slate-500">합반</div>
                      <div className="text-sm font-extrabold text-orange-700">
                        {st.mergedTaxiCohorts}회
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/80 px-2 py-1.5 text-center">
                      <div className="text-[10px] text-slate-500">주말 택경</div>
                      <div className="text-sm font-extrabold text-emerald-700">
                        {st.weekendCohorts}회
                      </div>
                    </div>
                    <div className="rounded-lg bg-rose-50/90 px-2 py-1.5 text-center">
                      <div className="text-[10px] text-rose-600">법정</div>
                      <div className="text-sm font-extrabold text-rose-700">
                        {st.beopjeongDays}일
                      </div>
                    </div>
                    <div className="rounded-lg bg-amber-50/90 px-2 py-1.5 text-center">
                      <div className="text-[10px] text-amber-700">일기</div>
                      <div className="text-sm font-extrabold text-amber-800">
                        {st.ilgiDays}일
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-between border-t border-slate-200/60 pt-1.5 text-[11px] text-slate-500">
                    <span>기피합계 / 인원</span>
                    <span className="font-semibold text-slate-700">
                      <strong className="text-rose-700">{st.dislikedDays}일</strong> · {st.totalTrainees.toLocaleString()}명
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {/* Granular Per-Team Course Breakdown Matrix */}
        <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2">
            <span className="text-xs font-extrabold text-slate-800">
              {year}년 팀별 과정 세분화 통계 (버스·합반·법정·일기·기타 비교)
            </span>
            <span className="text-[11px] font-semibold text-rose-700">
              기피 과정({dislikedCategories.join('·') || '없음'}) 편차 {maxDisliked - minDisliked}일
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-center text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] text-slate-600">
                  <th className="px-3 py-2 text-left font-bold">팀</th>
                  <th className="px-2 py-2 font-bold">총 일수</th>
                  <th className="px-2 py-2 font-bold text-indigo-700">버스양성</th>
                  <th className="px-2 py-2 font-bold text-orange-700">1·2합반</th>
                  <th className="px-2 py-2 font-bold text-emerald-700">택양(단독)</th>
                  <th className="px-2 py-2 font-bold text-teal-700">주말택경</th>
                  <th className="px-2 py-2 font-bold text-rose-700 bg-rose-50/50">법정</th>
                  <th className="px-2 py-2 font-bold text-amber-700 bg-amber-50/50">일기</th>
                  <th className="px-2 py-2 font-extrabold text-rose-800 bg-rose-100/50">기피합계</th>
                  <th className="px-2 py-2 font-bold text-slate-600">버심·버기·화기 등</th>
                  <th className="px-3 py-2 text-right font-bold">담당 인원</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.map((st) => {
                  const team = teamMap.get(st.teamId);
                  const pal = getTeamPalette(team?.color);
                  return (
                    <tr key={st.teamId} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2 text-left">
                        <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${pal.badge}`}>
                          {st.teamName}
                        </span>
                      </td>
                      <td className="px-2 py-2 font-extrabold tabular-nums text-slate-900">
                        {st.totalDays}일
                      </td>
                      <td className="px-2 py-2 font-semibold tabular-nums text-indigo-700">
                        {st.busCohorts}기 ({st.busDays}일)
                      </td>
                      <td className="px-2 py-2 font-semibold tabular-nums text-orange-700">
                        {st.mergedTaxiCohorts}회 ({st.mergedTaxiDays}일)
                      </td>
                      <td className="px-2 py-2 tabular-nums text-emerald-700">
                        {st.soloTaxiDays}일
                      </td>
                      <td className="px-2 py-2 font-semibold tabular-nums text-teal-700">
                        {st.weekendCohorts}회 ({st.weekendDays}일)
                      </td>
                      <td className="px-2 py-2 font-bold tabular-nums text-rose-700 bg-rose-50/30">
                        {st.beopjeongDays}일
                      </td>
                      <td className="px-2 py-2 font-bold tabular-nums text-amber-800 bg-amber-50/30">
                        {st.ilgiDays}일
                      </td>
                      <td className="px-2 py-2 font-black tabular-nums text-rose-900 bg-rose-50/70">
                        {st.dislikedDays}일 ({st.dislikedCohorts}회)
                      </td>
                      <td className="px-2 py-2 tabular-nums text-slate-600">
                        {st.otherShortDays}일
                      </td>
                      <td className="px-3 py-2 text-right font-bold tabular-nums text-slate-800">
                        {st.totalTrainees.toLocaleString()}명
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
        {/* Granular Legal Education Breakdown per Team */}
        <div className="mt-4 overflow-hidden rounded-xl border border-rose-200/80">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/80 bg-rose-50/70 px-3.5 py-2">
            <span className="text-xs font-extrabold text-rose-900">
              {year}년 팀별 법정교육 세부 분포 (택시 · 화물 · 택시+화물 · 버스)
            </span>
            <span className="text-[11px] font-medium text-rose-700">
              일정 수정 시 법정 세부 구분을 지정하면 자동으로 집계됩니다.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-center text-xs">
              <thead>
                <tr className="border-b border-rose-100 bg-white text-[11px] text-slate-600">
                  <th className="px-3 py-1.5 text-left font-bold">팀</th>
                  <th className="px-2 py-1.5 font-bold text-rose-700">법정(택시)</th>
                  <th className="px-2 py-1.5 font-bold text-rose-700">법정(화물)</th>
                  <th className="px-2 py-1.5 font-bold text-rose-700">법정(택시+화물)</th>
                  <th className="px-2 py-1.5 font-bold text-rose-700">법정(버스)</th>
                  <th className="px-2 py-1.5 font-bold text-slate-500">미지정</th>
                  <th className="px-3 py-1.5 font-extrabold text-rose-900 bg-rose-50/60">법정 합계</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {stats.map((st) => {
                  const team = teamMap.get(st.teamId);
                  const pal = getTeamPalette(team?.color);
                  const b = st.beopjeongBreakdown;
                  return (
                    <tr key={`leg-${st.teamId}`} className="hover:bg-rose-50/30">
                      <td className="px-3 py-1.5 text-left">
                        <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${pal.badge}`}>
                          {st.teamName}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 font-semibold tabular-nums text-slate-800">{b['택시'] ?? 0}일</td>
                      <td className="px-2 py-1.5 font-semibold tabular-nums text-slate-800">{b['화물'] ?? 0}일</td>
                      <td className="px-2 py-1.5 font-semibold tabular-nums text-slate-800">{b['택시+화물'] ?? 0}일</td>
                      <td className="px-2 py-1.5 font-semibold tabular-nums text-slate-800">{b['버스'] ?? 0}일</td>
                      <td className="px-2 py-1.5 tabular-nums text-slate-400">{b['미지정'] ?? 0}일</td>
                      <td className="px-3 py-1.5 font-extrabold tabular-nums text-rose-900 bg-rose-50/40">
                        {st.beopjeongDays}일
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 1~12 Month x Team Workload Heatmap Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-3">
          <h3 className="text-base font-bold text-slate-900">
            월별 팀 교육일수 한눈에 보기 (클릭 시 해당 월 이동)
          </h3>
          <p className="text-xs text-slate-500">
            괄호 안 숫자는 해당 월의 버스양성 일수입니다.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-center text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3 py-2 text-left font-bold">팀</th>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <th key={m} className="px-1.5 py-2 font-bold">
                    <button
                      type="button"
                      onClick={() => onJumpToMonth(m)}
                      className="rounded px-1.5 py-0.5 hover:bg-blue-100 hover:text-blue-700"
                    >
                      {m}월
                    </button>
                  </th>
                ))}
                <th className="bg-slate-100 px-3 py-2 font-extrabold text-slate-800">합계</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stats.map((st) => {
                const team = teamMap.get(st.teamId);
                const pal = getTeamPalette(team?.color);
                return (
                  <tr key={st.teamId} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 text-left">
                      <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${pal.badge}`}>
                        {st.teamName}
                      </span>
                    </td>
                    {st.monthlyDays.map((days, idx) => {
                      const busD = st.monthlyBusDays[idx];
                      const intensity =
                        days === 0
                          ? 'bg-slate-50 text-slate-300'
                          : days >= 18
                            ? 'bg-blue-100 text-blue-900 font-bold'
                            : days >= 12
                              ? 'bg-blue-50 text-blue-800 font-semibold'
                              : 'bg-white text-slate-700';
                      return (
                        <td key={idx} className="p-1">
                          <button
                            type="button"
                            onClick={() => onJumpToMonth(idx + 1)}
                            className={`w-full rounded-lg py-1.5 transition hover:ring-2 hover:ring-blue-300 ${intensity}`}
                          >
                            <div>{days}일</div>
                            {busD > 0 && (
                              <div className="text-[10px] font-medium text-indigo-600">
                                (버{busD})
                              </div>
                            )}
                          </button>
                        </td>
                      );
                    })}
                    <td className="bg-slate-50 px-3 py-2 font-extrabold text-slate-900">
                      {st.totalDays}일
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Conflicts & Warnings Panel */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
          {conflicts.length === 0 ? (
            <>
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              충돌 및 근태 부족 경고 없음
            </>
          ) : (
            <>
              <AlertTriangle className="h-5 w-5 text-red-500" />
              감지된 충돌·경고 ({conflicts.length}건)
            </>
          )}
        </h3>

        {conflicts.length === 0 ? (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            모든 과정이 중복 배정, 버스 연속 배정, 강의실 충돌, 근태 인원 부족 없이 안정적으로 배정되어 있습니다.
          </p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {conflicts.map((cf) => (
              <div
                key={cf.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                  cf.severity === 'error'
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      cf.severity === 'error'
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {cf.severity === 'error' ? '오류' : '주의'}
                  </span>
                  <span className="font-bold">{cf.cohortLabel}</span>
                  <span>{cf.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onEditCohortById(cf.cohortId)}
                  className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-50"
                >
                  일정 수정
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
