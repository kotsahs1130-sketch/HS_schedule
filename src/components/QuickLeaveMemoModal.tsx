import React, { useMemo, useState } from 'react';
import { CalendarPlus, FileText, Pencil, Trash2, UserMinus, X } from 'lucide-react';
import {
  LEAVE_TYPES,
  LeaveEntry,
  LeaveType,
  Team,
} from '../types/schedule';
import { getActiveMembers } from '../data/default2027';
import { formatShortDate, generateId, getDayOfWeek, getWeekdayName, isDateInRange, WeekBlock } from '../utils/dateUtils';
import { getTeamPalette } from '../utils/themeUtils';

interface QuickLeaveMemoModalProps {
  week: WeekBlock;
  monthLabel: string;
  teams: Team[];
  leaves: LeaveEntry[];
  weeklyNote: string;
  dailyNotes: Record<string, string>;
  onClose: () => void;
  onAddLeave: (leave: LeaveEntry) => void;
  onUpdateLeave: (leave: LeaveEntry) => void;
  onDeleteLeave: (leaveId: string) => void;
  onSaveNotes: (weekMonday: string, weeklyNote: string, updatedDailyNotes: Record<string, string>) => void;
}

export const QuickLeaveMemoModal: React.FC<QuickLeaveMemoModalProps> = ({
  week,
  monthLabel,
  teams,
  leaves,
  weeklyNote,
  dailyNotes,
  onClose,
  onAddLeave,
  onUpdateLeave,
  onDeleteLeave,
  onSaveNotes,
}) => {
  const [editingLeaveId, setEditingLeaveId] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState(teams[0]?.id ?? '');
  const selectedTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? teams[0],
    [teams, selectedTeamId],
  );
  const activeMembers = useMemo(
    () => (selectedTeam ? getActiveMembers(selectedTeam) : []),
    [selectedTeam],
  );
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const effectiveMemberId =
    activeMembers.find((m) => m.id === selectedMemberId)?.id ?? activeMembers[0]?.id ?? '';

  const [startDate, setStartDate] = useState(week.weekdays[0]);
  const [endDate, setEndDate] = useState(week.weekdays[0]);
  const [leaveType, setLeaveType] = useState<LeaveType>('연차');
  const [leaveNote, setLeaveNote] = useState('');

  const [noteText, setNoteText] = useState(weeklyNote);
  const [localDailyNotes, setLocalDailyNotes] = useState<Record<string, string>>(() => {
    const obj: Record<string, string> = {};
    for (const d of week.weekdays) {
      obj[d] = dailyNotes[d] ?? '';
    }
    return obj;
  });

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const weekLeaves = useMemo(() => {
    const wStart = week.weekdays[0];
    const wEnd = week.sunday;
    return leaves
      .filter((lv) => lv.startDate <= wEnd && lv.endDate >= wStart)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [leaves, week]);

  const handleStartEdit = (lv: LeaveEntry) => {
    setEditingLeaveId(lv.id);
    setSelectedTeamId(lv.teamId);
    setSelectedMemberId(lv.memberId);
    setStartDate(lv.startDate);
    setEndDate(lv.endDate);
    setLeaveType(lv.type);
    setLeaveNote(lv.note ?? '');
  };

  const handleQuickSaveLeave = () => {
    if (!selectedTeam || !effectiveMemberId || !startDate) return;
    const member = activeMembers.find((m) => m.id === effectiveMemberId);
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
      note: leaveNote.trim() || undefined,
    };

    if (editingLeaveId) {
      onUpdateLeave(payload);
      setEditingLeaveId(null);
    } else {
      onAddLeave(payload);
    }
    setLeaveNote('');
  };

  const handleSaveAllNotes = () => {
    onSaveNotes(week.monday, noteText.trim(), localDailyNotes);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-white">
              <CalendarPlus className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {monthLabel} 근태 및 특이사항 관리
              </h2>
              <p className="text-xs text-slate-500">
                {formatShortDate(week.weekdays[0])} ~ {formatShortDate(week.weekdays[4])}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Quick Add / Edit Attendance */}
          <div
            className={`rounded-xl border p-3.5 ${
              editingLeaveId ? 'border-blue-300 bg-blue-50/50' : 'border-amber-200 bg-amber-50/50'
            }`}
          >
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <UserMinus className="h-4 w-4 text-amber-600" />
                {editingLeaveId ? '선택한 근태 수정 중' : '이 주 근태 빠른 입력'}
              </div>
              {editingLeaveId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLeaveId(null);
                    setLeaveNote('');
                  }}
                  className="text-[11px] font-bold text-slate-500 hover:text-slate-800"
                >
                  수정 취소
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={selectedTeam?.id ?? ''}
                onChange={(e) => {
                  setSelectedTeamId(e.target.value);
                  setSelectedMemberId('');
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({getActiveMembers(t).length}명)
                  </option>
                ))}
              </select>

              <select
                value={effectiveMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                disabled={activeMembers.length === 0}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold disabled:bg-slate-100"
              >
                {activeMembers.length === 0 ? (
                  <option value="">팀원 없음</option>
                ) : (
                  activeMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name.trim()}
                    </option>
                  ))
                )}
              </select>

              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate < e.target.value) setEndDate(e.target.value);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />

              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />

              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                {LEAVE_TYPES.map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={leaveNote}
                onChange={(e) => setLeaveNote(e.target.value)}
                placeholder="표기 메모 (예: 장재휴, 병가)"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="mt-3 flex gap-2">
              {editingLeaveId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingLeaveId(null);
                    setLeaveNote('');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  취소
                </button>
              )}
              <button
                type="button"
                onClick={handleQuickSaveLeave}
                disabled={!effectiveMemberId}
                className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40 ${
                  editingLeaveId ? 'bg-blue-600 hover:bg-blue-700' : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {editingLeaveId ? '근태 수정 저장' : '근태 등록'}
              </button>
            </div>

            {/* Week Attendance List */}
            {weekLeaves.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-amber-200/70 pt-2.5">
                <div className="text-[11px] font-bold text-amber-800">
                  이 주 등록된 근태 ({weekLeaves.length}건 · 연필 클릭 시 수정)
                </div>
                {weekLeaves.map((lv) => {
                  const tm = teamMap.get(lv.teamId);
                  const pal = getTeamPalette(tm?.color);
                  return (
                    <div
                      key={lv.id}
                      className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs shadow-sm ${
                        editingLeaveId === lv.id ? 'bg-blue-50 ring-1 ring-blue-400' : 'bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${pal.badge}`}>
                          {tm?.name}
                        </span>
                        <span className="font-bold text-slate-900">{lv.memberName}</span>
                        <span className="text-[11px] text-slate-500">
                          {lv.note ? `${lv.type}·${lv.note}` : lv.type}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatShortDate(lv.startDate)}
                          {lv.endDate !== lv.startDate && `~${formatShortDate(lv.endDate)}`}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(lv)}
                          className="rounded p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                          title="수정"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (editingLeaveId === lv.id) setEditingLeaveId(null);
                            onDeleteLeave(lv.id);
                          }}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="삭제"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Weekly & Daily Notes */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <FileText className="h-4 w-4 text-slate-600" />
              주간 및 요일별 특이사항 메모
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                우측 &lsquo;근태 및 특이사항&rsquo; 칸 하단 메모
              </label>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="예: 차량 점검일, 외부 견학, 공지사항 등"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-slate-600">
                날짜별 한줄 메모 (예: 테슬라 13시 안양, 2기 입원 후 입교)
              </label>
              <div className="space-y-1.5">
                {week.weekdays.map((d) => (
                  <div key={d} className="flex items-center gap-2">
                    <span className="w-16 shrink-0 text-[11px] font-bold text-slate-600">
                      {Number(d.slice(5, 7))}/{Number(d.slice(8, 10))}({getWeekdayName(getDayOfWeek(d))})
                    </span>
                    <input
                      type="text"
                      value={localDailyNotes[d] ?? ''}
                      onChange={(e) =>
                        setLocalDailyNotes((prev) => ({ ...prev, [d]: e.target.value }))
                      }
                      placeholder="특이사항 없음"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Preview of how right column looks */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
            <div className="mb-1 text-[11px] font-bold text-slate-400">우측 칸 미리보기</div>
            <div className="space-y-0.5 font-medium text-slate-800">
              {week.weekdays.map((d) => {
                const dayLvs = weekLeaves.filter((lv) => isDateInRange(d, lv.startDate, lv.endDate));
                const dowName = getWeekdayName(getDayOfWeek(d));
                return (
                  <div key={d}>
                    <span className="font-bold text-slate-500">{dowName}:</span>{' '}
                    {dayLvs
                      .map((lv) => `${lv.memberName}(${lv.note || lv.type})`)
                      .join(', ')}
                  </div>
                );
              })}
              {noteText.trim() && (
                <div className="mt-1 border-t border-slate-100 pt-1 text-[11px] text-blue-700">
                  ※ {noteText.trim()}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={handleSaveAllNotes}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            메모 저장
          </button>
        </div>
      </div>
    </div>
  );
};
