import React from 'react';
import {
  AlertTriangle,
  Award,
  Bus,
  CalendarRange,
  CheckCircle2,
  Download,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Cohort,
  ConflictItem,
  Team,
  TeamFairnessStats,
} from '../types/schedule';
import { getTeamPalette } from '../utils/themeUtils';

interface AnnualOverviewViewProps {
  year: number;
  cohorts: Cohort[];
  teams: Team[];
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
  stats,
  conflicts,
  onJumpToMonth,
  onEditCohortById,
  onAutoAssignAll,
  onExportFullExcel,
}) => {
  const teamMap = new Map(teams.map((t) => [t.id, t]));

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

  const errorCount = conflicts.filter((c) => c.severity === 'error').length;
  const warningCount = conflicts.filter((c) => c.severity === 'warning').length;

  return (
    <div className="space-y-5">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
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

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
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

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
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

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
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

        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-1">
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
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              전체 재최적화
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
                  </div>

                  <div className="flex justify-between border-t border-slate-200/60 pt-1.5 text-[11px] text-slate-500">
                    <span>담당 인원</span>
                    <span className="font-semibold text-slate-700">
                      {st.totalTrainees.toLocaleString()}명
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 1~12 Month x Team Workload Heatmap Matrix */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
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
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h3 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-900">
          {conflicts.length === 0 ? (
            <>
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              충돌 및 휴가 부족 경고 없음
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
            모든 과정이 중복 배정, 버스 연속 배정, 강의실 충돌, 휴가 인원 부족 없이 안정적으로 배정되어 있습니다.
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
                  className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50"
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
