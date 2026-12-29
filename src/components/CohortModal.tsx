import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  Cohort,
  COURSE_CATEGORIES,
  CourseCategory,
  LeaveEntry,
  LEGAL_SUBTYPES,
  RoomId,
  ROOMS,
  ScheduleSettings,
  Team,
} from '../types/schedule';
import { expandDateRange, formatShortDate, generateId, isWeekendDate } from '../utils/dateUtils';
import { getRequiredStaff, getTeamAvailabilityOnDate } from '../engine/scheduler';

interface CohortModalProps {
  cohort: Cohort | null; // null = create new
  initialDate?: string;
  initialRoom?: RoomId;
  teams: Team[];
  leaves: LeaveEntry[];
  settings: ScheduleSettings;
  onClose: () => void;
  onSave: (cohort: Cohort, rebalanceAfter: boolean) => void;
  onDelete?: (cohortId: string, rebalanceAfter: boolean) => void;
}

export const CohortModal: React.FC<CohortModalProps> = ({
  cohort,
  initialDate,
  initialRoom,
  teams,
  leaves,
  settings,
  onClose,
  onSave,
  onDelete,
}) => {
  const isNew = !cohort;
  const defaultDate = initialDate ?? `${settings.year}-01-11`;

  const [category, setCategory] = useState<CourseCategory>(cohort?.category ?? '택양');
  const [label, setLabel] = useState(cohort?.label ?? '');
  const [trainees, setTrainees] = useState<number>(cohort?.trainees ?? 32);
  const [room, setRoom] = useState<RoomId>(cohort?.room ?? initialRoom ?? '3강의실');
  const [isMergedTaxi, setIsMergedTaxi] = useState<boolean>(cohort?.isMergedTaxi ?? false);
  const [teamId, setTeamId] = useState<string>(cohort?.teamId ?? '');
  const [locked, setLocked] = useState<boolean>(cohort?.locked ?? false);
  const [notes, setNotes] = useState<string>(cohort?.notes ?? '');
  const [dates, setDates] = useState<string[]>(
    cohort?.dates && cohort.dates.length > 0 ? [...cohort.dates].sort() : [defaultDate],
  );
  const [dayOverrides, setDayOverrides] = useState<Record<string, string>>(
    cohort?.dayOverrides ? { ...cohort.dayOverrides } : {},
  );

  // Quick range generator inputs
  const [rangeStart, setRangeStart] = useState(dates[0] ?? defaultDate);
  const [rangeEnd, setRangeEnd] = useState(dates[dates.length - 1] ?? defaultDate);
  const [skipWeekends, setSkipWeekends] = useState(!(cohort?.isWeekend ?? false));
  const [addSingleDate, setAddSingleDate] = useState(defaultDate);
  const [deleteRebalance, setDeleteRebalance] = useState(false);

  const reqStaff = getRequiredStaff(category, settings);

  const teamDailyStatus = useMemo(() => {
    if (!teamId) return [];
    const team = teams.find((t) => t.id === teamId);
    if (!team) return [];
    return dates.map((d) => {
      const av = getTeamAvailabilityOnDate(team, d, leaves, settings);
      return { date: d, ...av, ok: av.available >= reqStaff };
    });
  }, [teamId, teams, dates, leaves, settings, reqStaff]);

  const applyRange = () => {
    const generated = expandDateRange(rangeStart, rangeEnd, skipWeekends);
    if (generated.length > 0) {
      setDates(generated);
    }
  };

  const handleAddSingleDate = () => {
    if (!addSingleDate) return;
    if (!dates.includes(addSingleDate)) {
      setDates([...dates, addSingleDate].sort());
    }
  };

  const handleRemoveDate = (d: string) => {
    if (dates.length <= 1) return;
    setDates(dates.filter((x) => x !== d));
    if (dayOverrides[d]) {
      const next = { ...dayOverrides };
      delete next[d];
      setDayOverrides(next);
    }
  };

  const buildCohort = (lockIfManual: boolean): Cohort => {
    const sortedDates = [...dates].sort();
    const cleanedOverrides: Record<string, string> = {};
    for (const d of sortedDates) {
      if (dayOverrides[d]) cleanedOverrides[d] = dayOverrides[d];
    }
    return {
      id: cohort?.id ?? generateId('c'),
      category,
      label: label.trim() || category,
      dates: sortedDates,
      trainees: Math.max(0, Number(trainees) || 0),
      room,
      isMergedTaxi,
      isWeekend: sortedDates.some(isWeekendDate),
      teamId: teamId || null,
      locked: lockIfManual && Boolean(teamId) ? true : locked,
      manualOverride: true,
      dayOverrides: Object.keys(cleanedOverrides).length > 0 ? cleanedOverrides : undefined,
      notes: notes.trim() || undefined,
    };
  };

  const handleSubmit = (rebalanceAfter: boolean) => {
    if (dates.length === 0) return;
    // If rebalancing after manual edit & user picked a team, keep this cohort locked so it stays pinned
    const shouldLockThis = rebalanceAfter && Boolean(teamId);
    onSave(buildCohort(shouldLockThis), rebalanceAfter);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {isNew ? '새 교육 일정 추가' : '교육 일정 및 배정 수정'}
              </h2>
              <p className="text-xs text-slate-500">
                수정 후 &ldquo;이후 일정 균등 재배정&rdquo;으로 뒤 일정을 자동 재조정할 수 있습니다.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Row 1: Category, Label, Trainees */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">과정 구분</label>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as CourseCategory;
                  setCategory(nextCat);
                  if (nextCat === '버신10' || nextCat === '버신5') {
                    if (room !== '관제동' && room !== '4강의실') setRoom('관제동');
                    setIsMergedTaxi(false);
                  } else if (nextCat === '택양') {
                    setTrainees(32);
                  } else if (nextCat === '법정' && (!label.trim() || label.trim() === '법정')) {
                    setLabel('택시');
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                {COURSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                {category === '법정' ? '법정 세부 구분 / 업체명' : '업체 / 기수명'}
              </label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={
                  category === '법정'
                    ? '예: 택시, 화물, 택시+화물, 버스'
                    : '예: 고용 1기, 소방청1, 12기(합반)'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">1일 인원 (명)</label>
              <input
                type="number"
                min={0}
                max={500}
                value={trainees}
                onChange={(e) => setTrainees(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          {/* Legal Education Sub-type Quick Picker */}
          {category === '법정' && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/60 px-3.5 py-2.5">
              <div className="mb-1.5 text-[11px] font-bold text-rose-900">
                법정교육 세부 구분 빠른 선택 (통계에 세부 항목으로 자동 집계됩니다)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {LEGAL_SUBTYPES.map((sub) => {
                  const active = label.trim() === sub;
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setLabel(sub)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        active
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'border border-rose-200 bg-white text-rose-800 hover:bg-rose-100'
                      }`}
                    >
                      법정({sub})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Row 2: Room & Team & Lock */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">강의실</label>
              <select
                value={room}
                onChange={(e) => {
                  const r = e.target.value as RoomId;
                  setRoom(r);
                  if (r !== '1강의실' && r !== '2강의실') setIsMergedTaxi(false);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                {ROOMS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                    {r === '관제동' ? ' (버스 1순위)' : r === '1강의실' || r === '2강의실' ? ' (택시 합반)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">담당 팀</label>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="">미배정 (자동배정 대상)</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setLocked(!locked)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                  locked
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {locked ? '배정 잠금됨 (재배정 제외)' : '잠금 해제 (재배정 허용)'}
              </button>
            </div>
          </div>

          {/* Merged Taxi option */}
          {(category === '택양' || category === '택경') && (
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-orange-200 bg-orange-50/70 px-3 py-2 text-xs font-medium text-orange-900">
              <input
                type="checkbox"
                checked={isMergedTaxi}
                onChange={(e) => {
                  setIsMergedTaxi(e.target.checked);
                  if (e.target.checked && room !== '1강의실' && room !== '2강의실') {
                    setRoom('1강의실');
                  }
                }}
                className="h-4 w-4 rounded border-orange-300 text-orange-600 focus:ring-orange-500"
              />
              1·2강의실 택시 합반 과정으로 표시 (팀별 합반 순환 카운트에 반영)
            </label>
          )}

          {/* Dates Editor */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                교육 날짜 ({dates.length}일)
              </span>
              <span className="text-[11px] text-slate-500">
                기간 일괄 적용 또는 날짜 개별 추가/삭제 가능
              </span>
            </div>

            {/* Range helper */}
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <span className="text-xs text-slate-400">~</span>
              <input
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <label className="flex items-center gap-1 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={skipWeekends}
                  onChange={(e) => setSkipWeekends(e.target.checked)}
                  className="rounded border-slate-300"
                />
                주말 제외
              </label>
              <button
                type="button"
                onClick={applyRange}
                className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                기간 적용
              </button>
            </div>

            {/* Selected date chips */}
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {dates.map((d) => {
                const st = teamDailyStatus.find((x) => x.date === d);
                const subId = dayOverrides[d];
                return (
                  <span
                    key={d}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium ${
                      st && !st.ok && !subId
                        ? 'border-red-300 bg-red-50 text-red-700'
                        : subId
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {formatShortDate(d)}
                    {dates.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDate(d)}
                        className="ml-0.5 rounded-full p-0.5 hover:bg-slate-200"
                        title="날짜 삭제"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>

            {/* Add individual date */}
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={addSingleDate}
                onChange={(e) => setAddSingleDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              />
              <button
                type="button"
                onClick={handleAddSingleDate}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                날짜 1일 추가
              </button>
            </div>
          </div>

          {/* Per-day Staffing & Substitute Team Section */}
          {teamId && teamDailyStatus.some((s) => !s.ok) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                근태로 인한 인원 부족 날짜 감지 (최소 {reqStaff}명 필요)
              </div>
              <div className="space-y-2">
                {teamDailyStatus
                  .filter((s) => !s.ok)
                  .map((s) => (
                    <div
                      key={s.date}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs shadow-sm"
                    >
                      <div>
                        <span className="font-bold text-slate-800">{formatShortDate(s.date)}</span>
                        <span className="ml-2 text-red-600">
                          가용 {s.available}/{s.total}명
                          {s.absentNames.length > 0 && ` (근태: ${s.absentNames.join(', ')})`}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        <select
                          value={dayOverrides[s.date] ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDayOverrides((prev) => {
                              const next = { ...prev };
                              if (val) next[s.date] = val;
                              else delete next[s.date];
                              return next;
                            });
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
                        >
                          <option value="">대체 팀 없음 (경고 유지)</option>
                          {teams
                            .filter((t) => t.id !== teamId)
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name} 일일 대체 투입
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">메모 / 특이사항</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="예: 담당자 연락처, 차량 요청사항 등"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          {!isNew && onDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDelete(cohort.id, deleteRebalance)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                삭제
              </button>
              <label className="flex items-center gap-1 text-[11px] text-slate-500">
                <input
                  type="checkbox"
                  checked={deleteRebalance}
                  onChange={(e) => setDeleteRebalance(e.target.checked)}
                  className="rounded border-slate-300"
                />
                삭제 후 뒤 일정 재배정
              </label>
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              취소
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              이 일정만 저장
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              저장 + 이후 재배정
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
