import React, { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Eraser,
  Pencil,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  Cohort,
  COURSE_CATEGORIES,
  CourseCategory,
  LEAVE_TYPES,
  LeaveEntry,
  LeaveType,
  ScheduleSettings,
  Team,
} from '../types/schedule';
import { getActiveMembers, resolveMemberShortName } from '../data/default2027';
import { getDislikedCategories } from '../engine/scheduler';
import { formatShortDate, generateId, isDateInRange } from '../utils/dateUtils';
import { getTeamPalette, TEAM_COLOR_KEYS } from '../utils/themeUtils';

interface TeamLeaveViewProps {
  year: number;
  teams: Team[];
  leaves: LeaveEntry[];
  cohorts: Cohort[];
  settings: ScheduleSettings;
  onUpdateTeams: (teams: Team[]) => void;
  onAddLeave: (leave: LeaveEntry) => void;
  onUpdateLeave: (leave: LeaveEntry) => void;
  onDeleteLeave: (leaveId: string) => void;
  onUpdateSettings: (settings: ScheduleSettings) => void;
  onReassignWithLeaves: () => void;
}

export const TeamLeaveView: React.FC<TeamLeaveViewProps> = ({
  year,
  teams,
  leaves,
  cohorts,
  settings,
  onUpdateTeams,
  onAddLeave,
  onUpdateLeave,
  onDeleteLeave,
  onUpdateSettings,
  onReassignWithLeaves,
}) => {
  // Attendance (근태) input/edit form state
  const [editingLeaveId, setEditingLeaveId] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id ?? '');
  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? teams[0],
    [teams, selectedTeamId],
  );
  const activeMembersOfSelected = useMemo(
    () => (selectedTeam ? getActiveMembers(selectedTeam) : []),
    [selectedTeam],
  );

  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const effectiveMemberId =
    activeMembersOfSelected.find((m) => m.id === selectedMemberId)?.id ??
    activeMembersOfSelected[0]?.id ??
    '';

  const [leaveType, setLeaveType] = useState<LeaveType>('연차');
  const [startDate, setStartDate] = useState<string>(`${year}-01-18`);
  const [endDate, setEndDate] = useState<string>(`${year}-01-18`);
  const [note, setNote] = useState<string>('');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');

  const handleStartEditLeave = (lv: LeaveEntry) => {
    setEditingLeaveId(lv.id);
    setSelectedTeamId(lv.teamId);
    setSelectedMemberId(lv.memberId);
    setLeaveType(lv.type);
    setStartDate(lv.startDate);
    setEndDate(lv.endDate);
    setNote(lv.note ?? '');
  };

  const handleCancelEditLeave = () => {
    setEditingLeaveId(null);
    setNote('');
  };

  const handleSubmitLeave = () => {
    if (!selectedTeam || !effectiveMemberId || !startDate) return;
    const member = activeMembersOfSelected.find((m) => m.id === effectiveMemberId);
    if (!member) return;
    const finalEnd = endDate && endDate >= startDate ? endDate : startDate;

    const payload: LeaveEntry = {
      id: editingLeaveId ?? generateId('lv'),
      teamId: selectedTeam.id,
      memberId: member.id,
      memberName: member.name.trim(),
      startDate,
      endDate: finalEnd,
      type: leaveType,
      note: note.trim() || undefined,
    };

    if (editingLeaveId) {
      onUpdateLeave(payload);
      setEditingLeaveId(null);
    } else {
      onAddLeave(payload);
    }
    setNote('');
  };

  // Filtered leave list sorted by startDate
  const filteredLeaves = useMemo(() => {
    return [...leaves]
      .filter((lv) => {
        if (monthFilter === 'ALL') return true;
        const prefix = `${year}-${monthFilter.padStart(2, '0')}`;
        return lv.startDate.startsWith(prefix) || lv.endDate.startsWith(prefix);
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [leaves, monthFilter, year]);

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  // Count affected cohorts for a leave entry
  const countAffectedCohorts = (lv: LeaveEntry): number => {
    return cohorts.filter(
      (c) =>
        c.teamId === lv.teamId &&
        c.dates.some((d) => isDateInRange(d, lv.startDate, lv.endDate)),
    ).length;
  };

  // Team roster editing helpers (blank entries are automatically ignored in scheduling!)
  const handleMemberNameChange = (teamId: string, memberId: string, name: string) => {
    onUpdateTeams(
      teams.map((t) =>
        t.id === teamId
          ? {
              ...t,
              members: t.members.map((m) => (m.id === memberId ? { ...m, name } : m)),
            }
          : t,
      ),
    );
  };

  const handleMemberShortNameChange = (teamId: string, memberId: string, shortName: string) => {
    onUpdateTeams(
      teams.map((t) =>
        t.id === teamId
          ? {
              ...t,
              members: t.members.map((m) =>
                m.id === memberId ? { ...m, shortName } : m,
              ),
            }
          : t,
      ),
    );
  };

  const dislikedCategories = getDislikedCategories(settings);

  const handleToggleDislikedCategory = (cat: CourseCategory) => {
    const exists = dislikedCategories.includes(cat);
    const next = exists
      ? dislikedCategories.filter((c) => c !== cat)
      : [...dislikedCategories, cat];
    onUpdateSettings({
      ...settings,
      balanceDislikedCourses: true,
      dislikedCategories: next,
    });
  };

  const handleAddMemberSlot = (teamId: string) => {
    onUpdateTeams(
      teams.map((t) =>
        t.id === teamId
          ? {
              ...t,
              members: [...t.members, { id: generateId('m'), name: '', role: '교수' }],
            }
          : t,
      ),
    );
  };

  const handleRemoveMemberSlot = (teamId: string, memberId: string) => {
    onUpdateTeams(
      teams.map((t) =>
        t.id === teamId
          ? {
              ...t,
              members: t.members.filter((m) => m.id !== memberId),
            }
          : t,
      ),
    );
  };

  const handleTrimBlankSlots = (teamId: string) => {
    onUpdateTeams(
      teams.map((t) => {
        if (t.id !== teamId) return t;
        const active = getActiveMembers(t);
        return {
          ...t,
          members: active.length > 0 ? active : [{ id: generateId('m'), name: '', role: '팀장' }],
        };
      }),
    );
  };

  const handleAddTeam = () => {
    const nextNum = teams.length + 1;
    const color = TEAM_COLOR_KEYS[(nextNum - 1) % TEAM_COLOR_KEYS.length];
    onUpdateTeams([
      ...teams,
      {
        id: generateId('team'),
        name: `${nextNum}팀`,
        color,
        members: [
          { id: generateId('m'), name: `${nextNum}팀장`, role: '팀장' },
          { id: generateId('m'), name: `${nextNum}팀원A`, role: '교수' },
          { id: generateId('m'), name: '', role: '교수' },
        ],
      },
    ]);
  };

  const handleDeleteTeam = (teamId: string) => {
    if (teams.length <= 2) return;
    onUpdateTeams(teams.filter((t) => t.id !== teamId));
  };

  const handleTeamNameChange = (teamId: string, name: string) => {
    onUpdateTeams(teams.map((t) => (t.id === teamId ? { ...t, name } : t)));
  };

  const handleTeamColorCycle = (teamId: string) => {
    onUpdateTeams(
      teams.map((t) => {
        if (t.id !== teamId) return t;
        const idx = TEAM_COLOR_KEYS.indexOf(t.color);
        const nextColor = TEAM_COLOR_KEYS[(idx + 1) % TEAM_COLOR_KEYS.length];
        return { ...t, color: nextColor };
      }),
    );
  };

  return (
    <div className="space-y-6">
      {/* Compact Top Utility Strip with single small cautious Reassign button */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
        <div className="text-xs font-semibold text-slate-600">
          근태 등록·수정 및 규칙 변경은 즉시 저장됩니다. 시간표 팀 배정을 다시 계산할 때만 우측 버튼을 눌러주세요.
        </div>
        <button
          type="button"
          onClick={onReassignWithLeaves}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 transition hover:bg-amber-100"
          title="근태 및 배정 규칙을 반영해 잠금 해제된 일정을 다시 배정합니다 (확인 후 실행)"
        >
          <RefreshCw className="h-3 w-3" />
          근태·규칙 반영 재배정
        </button>
      </div>

      {/* SECTION 1: 전용 근태 입력/수정란 + 근태 목록 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Attendance Input/Edit Card */}
        <div
          className={`rounded-2xl border bg-white p-4 shadow-sm sm:p-5 lg:col-span-5 ${
            editingLeaveId ? 'border-blue-400 ring-2 ring-blue-100' : 'border-slate-200'
          }`}
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                  editingLeaveId ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
                }`}
              >
                <CalendarPlus className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingLeaveId ? '근태 내역 수정' : '근태 입력란'}
                </h2>
                <p className="text-xs text-slate-500">
                  {editingLeaveId
                    ? '날짜·유형·팀원·메모를 수정한 뒤 저장 버튼을 누르세요.'
                    : '연차·반차·대체휴무·출장·외근·교육 등 팀원 근태를 등록합니다.'}
                </p>
              </div>
            </div>
            {editingLeaveId && (
              <button
                type="button"
                onClick={handleCancelEditLeave}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-500 hover:bg-slate-100"
              >
                <X className="h-3 w-3" /> 취소
              </button>
            )}
          </div>

          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">소속 팀</label>
                <select
                  value={selectedTeam?.id ?? ''}
                  onChange={(e) => {
                    setSelectedTeamId(e.target.value);
                    setSelectedMemberId('');
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({getActiveMembers(t).length}명)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">팀원 선택</label>
                <select
                  value={effectiveMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  disabled={activeMembersOfSelected.length === 0}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
                >
                  {activeMembersOfSelected.length === 0 ? (
                    <option value="">등록된 팀원 없음</option>
                  ) : (
                    activeMembersOfSelected.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name.trim()}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">시작일</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStartDate(val);
                    if (!endDate || endDate < val) setEndDate(val);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">종료일</label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">근태 유형</label>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                >
                  {LEAVE_TYPES.map((lt) => (
                    <option key={lt} value={lt}>
                      {lt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">사유/메모 (선택)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="예: 연차, 본사 출장, 외근"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              {editingLeaveId && (
                <button
                  type="button"
                  onClick={handleCancelEditLeave}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  취소
                </button>
              )}
              <button
                type="button"
                onClick={handleSubmitLeave}
                disabled={!effectiveMemberId}
                className={`flex-1 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-40 ${
                  editingLeaveId
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-slate-900 hover:bg-slate-800'
                }`}
              >
                {editingLeaveId ? '근태 수정 저장' : '근태 등록'}
              </button>
            </div>
          </div>
        </div>

        {/* Registered Attendance List */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserMinus className="h-4 w-4 text-amber-600" />
              <h3 className="text-base font-bold text-slate-900">
                등록된 근태 현황 ({filteredLeaves.length}건)
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
              >
                <option value="ALL">전체 월</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={String(m)}>
                    {m}월
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredLeaves.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center">
              <UserMinus className="mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm font-semibold text-slate-500">등록된 근태가 없습니다.</p>
              <p className="mt-0.5 text-xs text-slate-400">
                왼쪽 근태 입력란에서 팀원 근태를 등록해 보세요.
              </p>
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {filteredLeaves.map((lv) => {
                const team = teamMap.get(lv.teamId);
                const pal = getTeamPalette(team?.color);
                const affected = countAffectedCohorts(lv);
                return (
                  <div
                    key={lv.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition ${
                      editingLeaveId === lv.id
                        ? 'border-blue-400 bg-blue-50/60'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-100/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${pal.badge}`}>
                        {team?.name ?? '팀'}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{lv.memberName}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                        {lv.type}
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        {formatShortDate(lv.startDate)}
                        {lv.endDate !== lv.startDate && ` ~ ${formatShortDate(lv.endDate)}`}
                      </span>
                      {affected > 0 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          배정 겹침 {affected}건
                        </span>
                      )}
                      {lv.note && <span className="text-xs text-slate-400">({lv.note})</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleStartEditLeave(lv)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                        title="근태 수정"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingLeaveId === lv.id) setEditingLeaveId(null);
                          onDeleteLeave(lv.id);
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="근태 삭제"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* SECTION 2: 팀 및 팀원 명단 (빈칸 자동 무시) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">팀 및 팀원 명단 관리</h2>
              <p className="text-xs text-slate-500">
                팀원이 2명뿐이어도 <strong>빈칸은 자동 무시</strong>됩니다. 성이 같은 교수님(예: 강주현·강지훈)은 우측 <strong>간략표기 칸</strong>에 <code>강주</code>/<code>강지</code>처럼 지정할 수 있으며, 비워두면 동성일 때 자동으로 앞 2글자가 표시됩니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAddTeam}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            팀 추가
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-5">
          {teams.map((team) => {
            const pal = getTeamPalette(team.color);
            const activeCount = getActiveMembers(team).length;
            const hasBlankSlots = team.members.some((m) => m.name.trim().length === 0);

            return (
              <div
                key={team.id}
                className={`flex flex-col rounded-xl border p-3.5 ${pal.border} ${pal.bgSoft}`}
              >
                <div className="mb-2.5 flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleTeamColorCycle(team.id)}
                      className={`h-5 w-5 shrink-0 rounded-full ${pal.bg} ring-2 ring-white shadow-sm`}
                      title="클릭하여 팀 색상 변경"
                    />
                    <input
                      type="text"
                      value={team.name}
                      onChange={(e) => handleTeamNameChange(team.id, e.target.value)}
                      className="w-20 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-extrabold text-slate-900 hover:border-slate-300 focus:border-blue-400 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-sm">
                      {activeCount}명
                    </span>
                    {teams.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTeam(team.id)}
                        className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-600"
                        title="팀 삭제"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Member input rows (empty allowed & ignored! + custom shortName for same surnames) */}
                <div className="mb-1 flex items-center gap-1 px-0.5 text-[10px] font-bold text-slate-500">
                  <span className="flex-1">이름</span>
                  <span className="w-14 text-center">간략표기</span>
                  <span className="w-5" />
                </div>
                <div className="flex-1 space-y-1.5">
                  {team.members.map((member, idx) => {
                    const isBlank = member.name.trim().length === 0;
                    const autoShort = isBlank
                      ? ''
                      : resolveMemberShortName(member.id, member.name, teams);
                    return (
                      <div key={member.id} className="flex items-center gap-1">
                        <input
                          type="text"
                          value={member.name}
                          onChange={(e) => handleMemberNameChange(team.id, member.id, e.target.value)}
                          placeholder={`팀원 ${idx + 1} (빈칸 무시)`}
                          className={`min-w-0 flex-1 rounded-lg border px-2 py-1.5 text-xs font-medium focus:border-blue-500 focus:outline-none ${
                            isBlank
                              ? 'border-dashed border-slate-300 bg-white/60 text-slate-400'
                              : 'border-slate-200 bg-white text-slate-800'
                          }`}
                        />
                        <input
                          type="text"
                          value={member.shortName ?? ''}
                          disabled={isBlank}
                          maxLength={5}
                          onChange={(e) =>
                            handleMemberShortNameChange(team.id, member.id, e.target.value)
                          }
                          placeholder={autoShort || '자동'}
                          title="휴가 간략 모드에 표시될 이름 (예: 강주, 강지). 비워두면 자동 표기"
                          className="w-14 shrink-0 rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-center text-xs font-bold text-amber-800 placeholder:font-normal placeholder:text-slate-400 focus:border-amber-500 focus:outline-none disabled:bg-slate-100/60"
                        />
                        {team.members.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMemberSlot(team.id, member.id)}
                            className="rounded p-1 text-slate-400 hover:bg-white hover:text-red-500"
                            title="칸 삭제"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-1 pt-2 border-t border-slate-200/60">
                  <button
                    type="button"
                    onClick={() => handleAddMemberSlot(team.id)}
                    className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-white"
                  >
                    <Plus className="h-3 w-3" /> 인원 칸 추가
                  </button>
                  {hasBlankSlots && (
                    <button
                      type="button"
                      onClick={() => handleTrimBlankSlots(team.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-white/80 hover:text-slate-700"
                      title="비어 있는 입력칸 정리"
                    >
                      <Eraser className="h-3 w-3" /> 빈칸 정리
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* SECTION 3: 과정별 최소 필요 인원 및 자동배정 규칙 설정 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Settings2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">과정별 최소 필요 인원 및 배정 규칙</h2>
            <p className="text-xs text-slate-500">
              근태로 팀 출근 인원이 아래 기준 미만으로 내려가면 자동 배정에서 제외(또는 대체 팀 지정)됩니다.
            </p>
          </div>
        </div>

        {/* Min Staff Grid */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
          {COURSE_CATEGORIES.map((cat) => (
            <div
              key={cat}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
            >
              <span className="text-xs font-bold text-slate-700">{cat}</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={settings.minStaff[cat] ?? 1}
                  onChange={(e) => {
                    const val = Math.max(1, Number(e.target.value) || 1);
                    onUpdateSettings({
                      ...settings,
                      minStaff: { ...settings.minStaff, [cat]: val },
                    });
                  }}
                  className="w-12 rounded-md border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-900"
                />
                <span className="text-[11px] text-slate-400">명</span>
              </div>
            </div>
          ))}
        </div>

        {/* Rule Toggles */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={settings.avoidConsecutiveBus}
              onChange={(e) =>
                onUpdateSettings({ ...settings, avoidConsecutiveBus: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            버스양성 연속 배정 금지
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={settings.rotateMergedTaxi}
              onChange={(e) =>
                onUpdateSettings({ ...settings, rotateMergedTaxi: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            1·2강의실 택시 합반 순환
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={settings.rotateWeekend}
              onChange={(e) =>
                onUpdateSettings({ ...settings, rotateWeekend: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            주말(택경) 순환 배정
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={settings.countHalfDayAsAbsent}
              onChange={(e) =>
                onUpdateSettings({ ...settings, countHalfDayAsAbsent: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            반차도 결원(근태)으로 계산
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2.5 text-xs font-bold text-rose-900 hover:bg-rose-50">
            <input
              type="checkbox"
              checked={settings.balanceDislikedCourses !== false}
              onChange={(e) =>
                onUpdateSettings({ ...settings, balanceDislikedCourses: e.target.checked })
              }
              className="h-4 w-4 rounded border-rose-300 text-rose-600"
            />
            기피 교육(법정·일기 등) 균등 순환 배정
          </label>
        </div>

        {/* Disliked Courses Selection */}
        <div className="mt-3 rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5">
          <div>
            <div className="text-xs font-extrabold text-rose-900">
              기피 교육 대상 과정 선택 (자동배정 시 팀별 균등 분배 및 연속 배정 방지)
            </div>
            <p className="text-[11px] text-rose-700/80">
              기본적으로 <strong>법정</strong>과 <strong>일기(일반기본)</strong>가 지정되어 있습니다. 변경 후 필요 시 상단의 &lsquo;근태·규칙 반영 재배정&rsquo; 버튼을 눌러주세요.
            </p>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {COURSE_CATEGORIES.map((cat) => {
              const selected = dislikedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleToggleDislikedCategory(cat)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                    selected
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'border border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-700'
                  }`}
                >
                  {selected ? `✓ ${cat}` : cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
