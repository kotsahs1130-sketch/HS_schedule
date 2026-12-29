import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Cloud,
  CloudOff,
  Database,
  KeyRound,
  Lock,
  Sparkles,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  Cohort,
  LeaveEntry,
  RoomId,
  ScheduleSettings,
  SupabaseConfig,
  Team,
  WorkspaceState,
} from './types/schedule';
import { createInitialWorkspace } from './data/default2027';
import {
  analyzeSchedule,
  refreshUnderstaffedAndSubstitutes,
  runAutoAssign,
} from './engine/scheduler';
import {
  exportScheduleToExcel,
  ParsedExcelResult,
} from './utils/excelService';
import {
  fetchRemoteWorkspace,
  hashPasscode,
  isSupabaseConfigured,
  loadLocalWorkspace,
  loadSupabaseConfig,
  saveLocalWorkspace,
  saveRemoteWorkspace,
  saveSupabaseConfig,
  subscribeRemoteWorkspace,
} from './utils/supabaseService';
import { fetchKoreanHolidays, getBuiltinKoreanHolidays } from './utils/holidayService';
import { MonthlyTimetableView } from './components/MonthlyTimetableView';
import { AnnualOverviewView } from './components/AnnualOverviewView';
import { TeamLeaveView } from './components/TeamLeaveView';
import { DataSyncView } from './components/DataSyncView';
import { CohortModal } from './components/CohortModal';
import {
  ConfirmReassignModal,
  PendingReassignRequest,
} from './components/ConfirmReassignModal';

type TabKey = 'monthly' | 'annual' | 'teams' | 'data';

function buildBootstrappedWorkspace(): WorkspaceState {
  const local = loadLocalWorkspace();
  if (local) return local;
  const fresh = createInitialWorkspace();
  fresh.cohorts = runAutoAssign(fresh.cohorts, fresh.teams, fresh.leaves, fresh.settings, {
    preserveLocked: true,
    reassignRooms: false,
  });
  return fresh;
}

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => buildBootstrappedWorkspace());
  const [activeTab, setActiveTab] = useState<TabKey>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  const [toast, setToast] = useState<string>('');

  // Modal state for adding / editing cohorts
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCohort, setEditingCohort] = useState<Cohort | null>(null);
  const [modalInitDate, setModalInitDate] = useState<string | undefined>(undefined);
  const [modalInitRoom, setModalInitRoom] = useState<RoomId | undefined>(undefined);

  // Supabase Realtime sync state
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() => loadSupabaseConfig());
  const [syncStatus, setSyncStatus] = useState<'local' | 'connected' | 'syncing' | 'error'>('local');
  const [syncMessage, setSyncMessage] = useState<string>('로컬 저장 모드');
  const [editorName, setEditorName] = useState<string>('센터 담당자');

  // Edit-only center passcode (anyone can view; 1-time passcode required to edit/save on a device)
  const [requiredPassHash, setRequiredPassHash] = useState<string>('');
  const [editUnlocked, setEditUnlocked] = useState<boolean>(true);
  const [passModalOpen, setPassModalOpen] = useState<boolean>(false);
  const [passInput, setPassInput] = useState('');
  const [passError, setPassError] = useState('');
  const [pendingReassign, setPendingReassign] = useState<PendingReassignRequest | null>(null);

  const pendingCommitRef = useRef<{
    updater: (prev: WorkspaceState) => WorkspaceState;
    notifyMsg?: string;
  } | null>(null);
  const latestUpdatedAtRef = useRef<string>(workspace.updatedAt);
  const workspaceRef = useRef<WorkspaceState>(workspace);
  const ignoreNextRemoteRef = useRef<string>('');
  const saveTimerRef = useRef<number | null>(null);
  const isDirtyPendingPushRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    latestUpdatedAtRef.current = workspace.updatedAt;
    workspaceRef.current = workspace;
  }, [workspace]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Keep local passcode hash synced with workspace.settings.centerPasscode
  useEffect(() => {
    let active = true;
    const rawCode = workspace.settings.centerPasscode?.trim() ?? '';
    if (!rawCode) {
      // Only clear if remote didn't enforce a separate hash
      if (!isSupabaseConfigured(supabaseConfig)) {
        setRequiredPassHash('');
        setEditUnlocked(true);
      }
      return;
    }
    void hashPasscode(rawCode).then((h) => {
      if (!active) return;
      setRequiredPassHash(h);
      try {
        const savedOk = localStorage.getItem(`hwaseong_edit_ok_${supabaseConfig.workspaceId}`);
        setEditUnlocked(savedOk === h);
      } catch {
        setEditUnlocked(false);
      }
    });
    return () => {
      active = false;
    };
  }, [workspace.settings.centerPasscode, supabaseConfig]);

  // Execute state update + localStorage save + debounced Supabase push
  const applyWorkspaceCommit = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState, notifyMsg?: string) => {
      setWorkspace((prev) => {
        const nextBase = updater(prev);
        const nowIso = new Date().toISOString();
        const next: WorkspaceState = {
          ...nextBase,
          updatedAt: nowIso,
          updatedBy: editorName,
        };
        latestUpdatedAtRef.current = nowIso;
        saveLocalWorkspace(next);

        if (isSupabaseConfigured(supabaseConfig)) {
          ignoreNextRemoteRef.current = nowIso;
          isDirtyPendingPushRef.current = true;
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(async () => {
            setSyncStatus('syncing');
            setSyncMessage('자동 저장 중...');
            const pHash = next.settings.centerPasscode
              ? await hashPasscode(next.settings.centerPasscode)
              : requiredPassHash || undefined;
            const res = await saveRemoteWorkspace(supabaseConfig, next, pHash);
            isDirtyPendingPushRef.current = false;
            if (res.ok) {
              setSyncStatus('connected');
              setSyncMessage('실시간 자동저장됨');
            } else {
              setSyncStatus('error');
              setSyncMessage(`동기화 오류: ${res.error}`);
            }
          }, 400);
        }
        return next;
      });
      if (notifyMsg) showToast(notifyMsg);
    },
    [editorName, supabaseConfig, requiredPassHash, showToast],
  );

  // Guarded commit: viewing is always free; editing asks center passcode once per device if configured
  const commitWorkspace = useCallback(
    (updater: (prev: WorkspaceState) => WorkspaceState, notifyMsg?: string) => {
      if (requiredPassHash && !editUnlocked) {
        pendingCommitRef.current = { updater, notifyMsg };
        setPassInput('');
        setPassError('');
        setPassModalOpen(true);
        return;
      }
      applyWorkspaceCommit(updater, notifyMsg);
    },
    [requiredPassHash, editUnlocked, applyWorkspaceCommit],
  );

  // Auto-sync official Korean holidays for workspace.year (merges missing holidays without overwriting custom ones)
  useEffect(() => {
    let cancelled = false;
    void fetchKoreanHolidays(workspace.year).then((res) => {
      if (cancelled) return;
      setWorkspace((prev) => {
        const merged: Record<string, string> = { ...res.holidays, ...prev.holidays };
        const prevKeys = Object.keys(prev.holidays);
        const mergedKeys = Object.keys(merged);
        if (
          prevKeys.length === mergedKeys.length &&
          mergedKeys.every((k) => prev.holidays[k] === merged[k])
        ) {
          return prev;
        }
        const next: WorkspaceState = { ...prev, holidays: merged };
        saveLocalWorkspace(next);
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [workspace.year]);

  // Initial remote pull, realtime subscription, + 15s polling & focus fallback (for wallboard/firewall resilience)
  useEffect(() => {
    if (!isSupabaseConfigured(supabaseConfig)) {
      setSyncStatus('local');
      setSyncMessage('로컬 저장 모드');
      return;
    }

    let cancelled = false;
    setSyncStatus('syncing');
    setSyncMessage('클라우드 연결 중...');

    const syncFromRemote = async (isInitial: boolean) => {
      if (isDirtyPendingPushRef.current) return;
      const res = await fetchRemoteWorkspace(supabaseConfig);
      if (cancelled) return;
      if (res.error) {
        setSyncStatus('error');
        setSyncMessage(`연결 오류: ${res.error}`);
        return;
      }
      if (res.passcodeHash) {
        setRequiredPassHash(res.passcodeHash);
        try {
          const savedOk = localStorage.getItem(`hwaseong_edit_ok_${supabaseConfig.workspaceId}`);
          setEditUnlocked(savedOk === res.passcodeHash);
        } catch {
          setEditUnlocked(false);
        }
      } else if (isInitial) {
        setRequiredPassHash('');
        setEditUnlocked(true);
      }

      if (res.state) {
        if (
          isInitial ||
          (res.state.updatedAt &&
            res.state.updatedAt !== ignoreNextRemoteRef.current &&
            res.state.updatedAt > latestUpdatedAtRef.current)
        ) {
          latestUpdatedAtRef.current = res.state.updatedAt;
          setWorkspace(res.state);
          saveLocalWorkspace(res.state);
          if (!isInitial) {
            showToast(`${res.state.updatedBy ?? '다른 기기'}의 변경사항이 자동 반영되었습니다.`);
          }
        }
        setSyncStatus('connected');
        setSyncMessage('실시간 자동저장됨');
      } else if (isInitial) {
        // First-time empty cloud DB: seed it automatically with current workspace (including centerPasscode 1130)
        const seedState = loadLocalWorkspace() ?? workspaceRef.current;
        const seedCode = seedState.settings.centerPasscode?.trim() || '1130';
        const finalSeed: WorkspaceState = {
          ...seedState,
          settings: { ...seedState.settings, centerPasscode: seedCode },
        };
        const pHash = seedCode ? await hashPasscode(seedCode) : undefined;
        const pushRes = await saveRemoteWorkspace(supabaseConfig, finalSeed, pHash);
        if (pushRes.ok) {
          if (pHash) {
            setRequiredPassHash(pHash);
            try {
              const savedOk = localStorage.getItem(`hwaseong_edit_ok_${supabaseConfig.workspaceId}`);
              setEditUnlocked(savedOk === pHash);
            } catch {
              setEditUnlocked(false);
            }
          }
          setSyncStatus('connected');
          setSyncMessage('실시간 자동저장됨');
        } else {
          setSyncStatus('error');
          setSyncMessage(`초기 저장 오류: ${pushRes.error}`);
        }
      }
    };

    void syncFromRemote(true);

    const unsub = subscribeRemoteWorkspace(supabaseConfig, (remoteState) => {
      if (remoteState.updatedAt === ignoreNextRemoteRef.current) return;
      if (isDirtyPendingPushRef.current) return;
      latestUpdatedAtRef.current = remoteState.updatedAt;
      setWorkspace(remoteState);
      saveLocalWorkspace(remoteState);
      showToast(`${remoteState.updatedBy ?? '다른 담당자'}가 일정을 업데이트했습니다.`);
    });

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromRemote(false);
      }
    }, 15000);

    const onFocusOrOnline = () => {
      void syncFromRemote(false);
    };
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);

    return () => {
      cancelled = true;
      unsub();
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
    };
  }, [supabaseConfig, showToast]);

  // Derived analytics & conflict detection
  const { stats, conflicts } = useMemo(
    () => analyzeSchedule(workspace.cohorts, workspace.teams, workspace.leaves, workspace.settings),
    [workspace.cohorts, workspace.teams, workspace.leaves, workspace.settings],
  );

  const errorCount = useMemo(
    () => conflicts.filter((c) => c.severity === 'error').length,
    [conflicts],
  );

  // Handlers (all reassign actions ask for explicit user confirmation first!)
  const handleAutoAssignAll = () => {
    const unlockedCount = workspace.cohorts.filter((c) => !c.locked).length;
    setPendingReassign({
      title: '연간 전체 자동 재배정 확인',
      scopeLabel: `${workspace.year}년 전체 (잠금 해제 ${unlockedCount}개 기수)`,
      description: '등록된 근태와 공정성 규칙(버스·합반·주말·기피교육)을 반영해 연간 전체 일정을 다시 배정하시겠습니까?',
      onConfirm: () => {
        commitWorkspace(
          (prev) => ({
            ...prev,
            cohorts: runAutoAssign(prev.cohorts, prev.teams, prev.leaves, prev.settings, {
              preserveLocked: true,
              reassignRooms: false,
            }),
          }),
          '잠금 일정을 제외하고 연간 전체를 공정하게 재배정했습니다.',
        );
      },
    });
  };

  const handleAutoAssignMonth = (month: number) => {
    const mm = String(month).padStart(2, '0');
    const fromDate = `${workspace.year}-${mm}-01`;
    const toDate = `${workspace.year}-${mm}-31`;
    const unlockedCount = workspace.cohorts.filter(
      (c) => !c.locked && (c.dates[0] ?? '') >= fromDate && (c.dates[0] ?? '') <= toDate,
    ).length;
    setPendingReassign({
      title: `${month}월 일정 재배정 확인`,
      scopeLabel: `${workspace.year}년 ${month}월 (잠금 해제 ${unlockedCount}개 기수)`,
      description: `${month}월의 잠금 해제된 일정만 이전 누적 실적과 근태에 맞춰 다시 배정하시겠습니까?`,
      onConfirm: () => {
        commitWorkspace(
          (prev) => ({
            ...prev,
            cohorts: runAutoAssign(prev.cohorts, prev.teams, prev.leaves, prev.settings, {
              fromDate,
              toDate,
              preserveLocked: true,
            }),
          }),
          `${month}월 일정을 공정하게 재배정했습니다.`,
        );
      },
    });
  };

  const handleAutoAssignFromDate = (fromDate: string, label: string) => {
    const unlockedCount = workspace.cohorts.filter(
      (c) => !c.locked && (c.dates[0] ?? '') >= fromDate,
    ).length;
    setPendingReassign({
      title: '이후 일정 균등 재배정 확인',
      scopeLabel: `${label} (잠금 해제 ${unlockedCount}개 기수)`,
      description: `${fromDate} 이전 일정은 그대로 유지하고, 이후 일정만 다시 배정하시겠습니까?`,
      onConfirm: () => {
        commitWorkspace(
          (prev) => ({
            ...prev,
            cohorts: runAutoAssign(prev.cohorts, prev.teams, prev.leaves, prev.settings, {
              fromDate,
              preserveLocked: true,
            }),
          }),
          `${label} 일정을 이전 누적 현황에 맞춰 균등 재배정했습니다.`,
        );
      },
    });
  };

  const handleToggleLockWeek = (dates: string[], lock: boolean) => {
    const dateSet = new Set(dates);
    commitWorkspace(
      (prev) => ({
        ...prev,
        cohorts: prev.cohorts.map((c) =>
          c.dates.some((d) => dateSet.has(d)) ? { ...c, locked: lock } : c,
        ),
      }),
      lock ? '해당 주차 일정을 잠금 처리했습니다.' : '해당 주차 잠금을 해제했습니다.',
    );
  };

  const handleSaveCohort = (saved: Cohort, rebalanceAfter: boolean) => {
    const doSave = (runRebalance: boolean) => {
      commitWorkspace((prev) => {
        const exists = prev.cohorts.some((c) => c.id === saved.id);
        let nextCohorts = exists
          ? prev.cohorts.map((c) => (c.id === saved.id ? saved : c))
          : [...prev.cohorts, saved];

        if (runRebalance && saved.dates.length > 0) {
          const fromDate = saved.dates[0];
          nextCohorts = runAutoAssign(nextCohorts, prev.teams, prev.leaves, prev.settings, {
            fromDate,
            preserveLocked: true,
          });
        } else {
          nextCohorts = refreshUnderstaffedAndSubstitutes(
            nextCohorts,
            prev.teams,
            prev.leaves,
            prev.settings,
            false,
          );
        }

        return { ...prev, cohorts: nextCohorts };
      }, runRebalance ? '일정 저장 후 이후 일정을 균등하게 재배정했습니다.' : '일정을 저장했습니다.');
      setModalOpen(false);
      setEditingCohort(null);
    };

    if (rebalanceAfter && saved.dates.length > 0) {
      setPendingReassign({
        title: '저장 및 이후 일정 재배정 확인',
        scopeLabel: `${saved.dates[0]} 이후 잠금 해제 일정`,
        description: `수정한 '${saved.category} ${saved.label}' 일정을 저장하고, 이후의 잠금 해제된 일정을 균등 재배정하시겠습니까?`,
        onConfirm: () => doSave(true),
      });
    } else {
      doSave(false);
    }
  };

  const handleDeleteCohort = (cohortId: string, rebalanceAfter: boolean) => {
    const target = workspace.cohorts.find((c) => c.id === cohortId);
    const doDelete = (runRebalance: boolean) => {
      commitWorkspace((prev) => {
        const t = prev.cohorts.find((c) => c.id === cohortId);
        let nextCohorts = prev.cohorts.filter((c) => c.id !== cohortId);
        if (runRebalance && t && t.dates.length > 0) {
          nextCohorts = runAutoAssign(nextCohorts, prev.teams, prev.leaves, prev.settings, {
            fromDate: t.dates[0],
            preserveLocked: true,
          });
        }
        return { ...prev, cohorts: nextCohorts };
      }, runRebalance ? '일정 삭제 후 이후 일정을 균등 재배정했습니다.' : '일정을 삭제했습니다.');
      setModalOpen(false);
      setEditingCohort(null);
    };

    if (rebalanceAfter && target && target.dates.length > 0) {
      setPendingReassign({
        title: '일정 삭제 및 이후 재배정 확인',
        scopeLabel: `${target.dates[0]} 이후 잠금 해제 일정`,
        description: `'${target.category} ${target.label}' 일정을 삭제하고 이후 일정을 재배정하시겠습니까?`,
        onConfirm: () => doDelete(true),
      });
    } else {
      doDelete(false);
    }
  };

  const handleUpdateTeams = (nextTeams: Team[]) => {
    commitWorkspace((prev) => ({
      ...prev,
      teams: nextTeams,
      cohorts: refreshUnderstaffedAndSubstitutes(
        prev.cohorts,
        nextTeams,
        prev.leaves,
        prev.settings,
        false,
      ),
    }));
  };

  const handleAddLeave = (leave: LeaveEntry) => {
    commitWorkspace((prev) => {
      const nextLeaves = [...prev.leaves, leave];
      const nextCohorts = refreshUnderstaffedAndSubstitutes(
        prev.cohorts,
        prev.teams,
        nextLeaves,
        prev.settings,
        false,
      );
      return { ...prev, leaves: nextLeaves, cohorts: nextCohorts };
    }, `${leave.memberName} 근태(${leave.type})를 등록했습니다.`);
  };

  const handleUpdateLeave = (updated: LeaveEntry) => {
    commitWorkspace((prev) => {
      const nextLeaves = prev.leaves.map((l) => (l.id === updated.id ? updated : l));
      const nextCohorts = refreshUnderstaffedAndSubstitutes(
        prev.cohorts,
        prev.teams,
        nextLeaves,
        prev.settings,
        false,
      );
      return { ...prev, leaves: nextLeaves, cohorts: nextCohorts };
    }, `${updated.memberName} 근태(${updated.type})를 수정했습니다.`);
  };

  const handleDeleteLeave = (leaveId: string) => {
    commitWorkspace((prev) => {
      const nextLeaves = prev.leaves.filter((l) => l.id !== leaveId);
      const nextCohorts = refreshUnderstaffedAndSubstitutes(
        prev.cohorts,
        prev.teams,
        nextLeaves,
        prev.settings,
        false,
      );
      return { ...prev, leaves: nextLeaves, cohorts: nextCohorts };
    }, '근태 기록을 삭제했습니다.');
  };

  const handleSaveNotes = (
    weekMonday: string,
    weeklyNote: string,
    updatedDailyNotes: Record<string, string>,
  ) => {
    commitWorkspace((prev) => {
      const nextWeekly = { ...(prev.weeklyNotes ?? {}) };
      if (weeklyNote) nextWeekly[weekMonday] = weeklyNote;
      else delete nextWeekly[weekMonday];

      const nextDaily = { ...(prev.dailyNotes ?? {}) };
      for (const [dt, txt] of Object.entries(updatedDailyNotes)) {
        if (txt.trim()) nextDaily[dt] = txt.trim();
        else delete nextDaily[dt];
      }
      return { ...prev, weeklyNotes: nextWeekly, dailyNotes: nextDaily };
    }, '주간·일별 특이사항 메모를 저장했습니다.');
  };

  const handleSaveSingleDateMemo = (date: string, memo: string) => {
    commitWorkspace((prev) => {
      const nextDaily = { ...(prev.dailyNotes ?? {}) };
      if (memo.trim()) nextDaily[date] = memo.trim();
      else delete nextDaily[date];
      return { ...prev, dailyNotes: nextDaily };
    }, memo.trim() ? '날짜 옆 메모를 저장했습니다.' : '해당 날짜 메모를 삭제했습니다.');
  };

  const handleSyncKoreanHolidays = async () => {
    const res = await fetchKoreanHolidays(workspace.year);
    commitWorkspace(
      (prev) => ({
        ...prev,
        holidays: { ...res.holidays, ...prev.holidays },
      }),
      res.source === 'builtin'
        ? `${workspace.year}년 내장 한국 공휴일(${res.fetchedCount}일)을 반영했습니다.`
        : `${workspace.year}년 최신 한국 공휴일(${res.fetchedCount}일)을 자동 연동했습니다.`,
    );
  };

  const handleAddHoliday = (date: string, name: string) => {
    if (!date || !name.trim()) return;
    commitWorkspace(
      (prev) => ({
        ...prev,
        holidays: { ...prev.holidays, [date]: name.trim() },
      }),
      `${date} 공휴일(${name.trim()})을 추가했습니다.`,
    );
  };

  const handleDeleteHoliday = (date: string) => {
    commitWorkspace((prev) => {
      const nextH = { ...prev.holidays };
      delete nextH[date];
      return { ...prev, holidays: nextH };
    }, `${date} 공휴일 표시를 제거했습니다.`);
  };

  const handleResetYearHolidays = () => {
    const builtin = getBuiltinKoreanHolidays(workspace.year);
    commitWorkspace(
      (prev) => ({
        ...prev,
        holidays: builtin,
      }),
      `${workspace.year}년 기본 한국 공휴일로 복원했습니다.`,
    );
  };

  const handleUpdateSettings = (nextSettings: ScheduleSettings) => {
    commitWorkspace((prev) => ({
      ...prev,
      settings: nextSettings,
      cohorts: refreshUnderstaffedAndSubstitutes(
        prev.cohorts,
        prev.teams,
        prev.leaves,
        nextSettings,
        false,
      ),
    }));
  };

  const handleApplyParsedExcel = (parsed: ParsedExcelResult, autoAssign: boolean) => {
    commitWorkspace((prev) => {
      const nextSettings = { ...prev.settings, year: parsed.year };
      const nextCohorts = autoAssign
        ? runAutoAssign(parsed.cohorts, prev.teams, prev.leaves, nextSettings, {
            preserveLocked: false,
            reassignRooms: false,
          })
        : parsed.cohorts;
      return {
        ...prev,
        year: parsed.year,
        cohorts: nextCohorts,
        holidays: { ...prev.holidays, ...parsed.holidays },
        settings: nextSettings,
      };
    }, `${parsed.year}년 엑셀 일정(${parsed.cohorts.length}개 기수)을 반영했습니다.`);
    setActiveTab('monthly');
    setSelectedMonth(1);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `화성체험센터_시간표백업_${workspace.year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON 백업 파일을 다운로드했습니다.');
  };

  const handleImportJson = (imported: WorkspaceState) => {
    commitWorkspace(() => imported, 'JSON 백업 데이터를 불러왔습니다.');
  };

  const handleResetDefault2027 = () => {
    const fresh = createInitialWorkspace();
    fresh.cohorts = runAutoAssign(fresh.cohorts, fresh.teams, fresh.leaves, fresh.settings, {
      preserveLocked: false,
    });
    commitWorkspace(() => fresh, '2027년 기본 일정으로 초기화 및 자동배정을 완료했습니다.');
    setSelectedMonth(1);
  };

  const handleSaveSupabaseSettings = async (cfg: SupabaseConfig, passcode?: string) => {
    saveSupabaseConfig(cfg);
    setSupabaseConfig(cfg);
    if (passcode !== undefined) {
      const trimmed = passcode.trim();
      if (trimmed) {
        const h = await hashPasscode(trimmed);
        setRequiredPassHash(h);
        setEditUnlocked(true);
        try {
          localStorage.setItem(`hwaseong_edit_ok_${cfg.workspaceId}`, h);
        } catch {
          // ignore
        }
      } else {
        setRequiredPassHash('');
        setEditUnlocked(true);
        try {
          localStorage.removeItem(`hwaseong_edit_ok_${cfg.workspaceId}`);
        } catch {
          // ignore
        }
      }
      applyWorkspaceCommit((prev) => ({
        ...prev,
        settings: { ...prev.settings, centerPasscode: trimmed },
      }));
    }
    showToast('클라우드 동기화 및 편집 비밀번호 설정을 저장했습니다.');
  };

  const handlePushToCloud = async () => {
    setSyncStatus('syncing');
    setSyncMessage('업로드 중...');
    const pHash = workspace.settings.centerPasscode
      ? await hashPasscode(workspace.settings.centerPasscode)
      : undefined;
    const res = await saveRemoteWorkspace(supabaseConfig, workspace, pHash);
    if (res.ok) {
      setSyncStatus('connected');
      setSyncMessage('실시간 동기화됨');
      showToast('현재 시간표를 클라우드에 업로드했습니다.');
    } else {
      setSyncStatus('error');
      setSyncMessage(`업로드 실패: ${res.error}`);
    }
  };

  const handlePullFromCloud = async () => {
    setSyncStatus('syncing');
    setSyncMessage('불러오는 중...');
    const res = await fetchRemoteWorkspace(supabaseConfig);
    if (res.error) {
      setSyncStatus('error');
      setSyncMessage(`불러오기 실패: ${res.error}`);
      return;
    }
    if (res.state) {
      setWorkspace(res.state);
      saveLocalWorkspace(res.state);
      setSyncStatus('connected');
      setSyncMessage('실시간 동기화됨');
      showToast('클라우드에서 최신 시간표를 불러왔습니다.');
    } else {
      setSyncStatus('connected');
      setSyncMessage('클라우드 데이터 없음');
      showToast('클라우드에 아직 저장된 데이터가 없습니다. 먼저 업로드해 주세요.');
    }
  };

  const handleDisconnectCloud = () => {
    const cleared: SupabaseConfig = { url: '', anonKey: '', workspaceId: 'hwaseong-2027' };
    saveSupabaseConfig(cleared);
    setSupabaseConfig(cleared);
    setSyncStatus('local');
    setSyncMessage('로컬 저장 모드');
    showToast('로컬 저장 모드로 전환했습니다.');
  };

  const handleUnlockPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = await hashPasscode(passInput);
    if (h && h === requiredPassHash) {
      try {
        localStorage.setItem(`hwaseong_edit_ok_${supabaseConfig.workspaceId}`, h);
      } catch {
        // ignore
      }
      setEditUnlocked(true);
      setPassModalOpen(false);
      setPassInput('');
      setPassError('');
      if (pendingCommitRef.current) {
        const pending = pendingCommitRef.current;
        pendingCommitRef.current = null;
        applyWorkspaceCommit(pending.updater, pending.notifyMsg);
      } else {
        showToast('편집 권한이 활성화되었습니다. 이 기기에서는 새로고침해도 유지됩니다.');
      }
    } else {
      setPassError('센터 공용 비밀번호가 일치하지 않습니다.');
    }
  };

  const handleLockEditing = () => {
    try {
      localStorage.removeItem(`hwaseong_edit_ok_${supabaseConfig.workspaceId}`);
    } catch {
      // ignore
    }
    setEditUnlocked(false);
    showToast('조회 전용 모드로 잠금했습니다. 수정 시 비밀번호를 다시 입력합니다.');
  };

  const navItems: Array<{ key: TabKey; label: string; shortLabel: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'monthly', label: '월간 시간표', shortLabel: '시간표', icon: <Calendar className="h-4 w-4" /> },
    {
      key: 'annual',
      label: '연간·공정성 통계',
      shortLabel: '통계',
      icon: <BarChart3 className="h-4 w-4" />,
      badge: errorCount > 0 ? errorCount : undefined,
    },
    {
      key: 'teams',
      label: '팀·인원 및 근태',
      shortLabel: '팀·근태',
      icon: <Users className="h-4 w-4" />,
      badge: workspace.leaves.length > 0 ? workspace.leaves.length : undefined,
    },
    { key: 'data', label: '엑셀·실시간 공유', shortLabel: '엑셀·DB', icon: <Database className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-10">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <Sparkles className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
                  화성체험센터 교육시간표
                </h1>
                <span className="rounded-md bg-blue-100 px-1.5 py-0.5 text-[11px] font-extrabold text-blue-800">
                  {workspace.year}
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block">
                1·2강의실 합반 · 관제동 버스양성 · 팀별 공정 자동배정 & 근태 관리
              </p>
            </div>
          </div>

          {/* Desktop Tabs */}
          <nav className="hidden items-center gap-1 rounded-xl bg-slate-100 p-1 md:flex">
            {navItems.map((item) => {
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActiveTab(item.key)}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  {item.label}
                  {item.badge !== undefined && (
                    <span
                      className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-none ${
                        item.key === 'annual'
                          ? 'bg-red-500 text-white'
                          : 'bg-amber-500 text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Status Pills: Edit Lock + Cloud Sync */}
          <div className="flex shrink-0 items-center gap-1.5">
            {requiredPassHash && (
              <button
                type="button"
                onClick={() => {
                  if (editUnlocked) {
                    handleLockEditing();
                  } else {
                    pendingCommitRef.current = null;
                    setPassInput('');
                    setPassError('');
                    setPassModalOpen(true);
                  }
                }}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                  editUnlocked
                    ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
                title={
                  editUnlocked
                    ? '현재 편집 가능 상태 (클릭 시 조회 전용으로 잠금)'
                    : '현재 조회 전용 상태 (클릭하여 편집 비밀번호 입력)'
                }
              >
                {editUnlocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                <span className="hidden sm:inline">{editUnlocked ? '편집 가능' : '조회 전용'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('data')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                syncStatus === 'connected'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : syncStatus === 'error'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {syncStatus === 'connected' ? (
                <Cloud className="h-3.5 w-3.5" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{syncMessage}</span>
              <span className="sm:hidden">{syncStatus === 'connected' ? '동기화' : '로컬'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] px-3 py-4 sm:px-6 sm:py-5">
        {activeTab === 'monthly' && (
          <MonthlyTimetableView
            year={workspace.year}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            cohorts={workspace.cohorts}
            teams={workspace.teams}
            leaves={workspace.leaves}
            holidays={workspace.holidays}
            weeklyNotes={workspace.weeklyNotes ?? {}}
            dailyNotes={workspace.dailyNotes ?? {}}
            settings={workspace.settings}
            conflicts={conflicts}
            onEditCohort={(c) => {
              setEditingCohort(c);
              setModalInitDate(undefined);
              setModalInitRoom(undefined);
              setModalOpen(true);
            }}
            onAddCohort={(date, room) => {
              setEditingCohort(null);
              setModalInitDate(date);
              setModalInitRoom(room);
              setModalOpen(true);
            }}
            onAddLeave={handleAddLeave}
            onUpdateLeave={handleUpdateLeave}
            onDeleteLeave={handleDeleteLeave}
            onSaveNotes={handleSaveNotes}
            onSaveSingleDateMemo={handleSaveSingleDateMemo}
            onAutoAssignMonth={handleAutoAssignMonth}
            onAutoAssignFromDate={handleAutoAssignFromDate}
            onAutoAssignAll={handleAutoAssignAll}
            onToggleLockWeek={handleToggleLockWeek}
            onExportMonthExcel={(m) => {
              exportScheduleToExcel(workspace, m);
              showToast(`${m}월 시간표 엑셀을 다운로드했습니다.`);
            }}
          />
        )}

        {activeTab === 'annual' && (
          <AnnualOverviewView
            year={workspace.year}
            cohorts={workspace.cohorts}
            teams={workspace.teams}
            settings={workspace.settings}
            stats={stats}
            conflicts={conflicts}
            onJumpToMonth={(m) => {
              setSelectedMonth(m);
              setActiveTab('monthly');
            }}
            onEditCohortById={(id) => {
              const found = workspace.cohorts.find((c) => c.id === id);
              if (found) {
                setEditingCohort(found);
                setModalOpen(true);
              }
            }}
            onAutoAssignAll={handleAutoAssignAll}
            onExportFullExcel={() => {
              exportScheduleToExcel(workspace);
              showToast(`${workspace.year}년 전체 시간표 엑셀을 다운로드했습니다.`);
            }}
          />
        )}

        {activeTab === 'teams' && (
          <TeamLeaveView
            year={workspace.year}
            teams={workspace.teams}
            leaves={workspace.leaves}
            cohorts={workspace.cohorts}
            settings={workspace.settings}
            onUpdateTeams={handleUpdateTeams}
            onAddLeave={handleAddLeave}
            onUpdateLeave={handleUpdateLeave}
            onDeleteLeave={handleDeleteLeave}
            onUpdateSettings={handleUpdateSettings}
            onReassignWithLeaves={handleAutoAssignAll}
          />
        )}

        {activeTab === 'data' && (
          <DataSyncView
            workspace={workspace}
            supabaseConfig={supabaseConfig}
            syncStatus={syncStatus}
            syncMessage={syncMessage}
            editorName={editorName}
            onChangeEditorName={setEditorName}
            onApplyParsedExcel={handleApplyParsedExcel}
            onExportFullExcel={() => {
              exportScheduleToExcel(workspace);
              showToast(`${workspace.year}년 전체 시간표 엑셀을 다운로드했습니다.`);
            }}
            onExportMonthExcel={(m) => {
              exportScheduleToExcel(workspace, m);
              showToast(`${m}월 시간표 엑셀을 다운로드했습니다.`);
            }}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onResetDefault2027={handleResetDefault2027}
            onSaveSupabaseConfig={handleSaveSupabaseSettings}
            onPushToCloud={handlePushToCloud}
            onPullFromCloud={handlePullFromCloud}
            onDisconnectCloud={handleDisconnectCloud}
            onSyncKoreanHolidays={handleSyncKoreanHolidays}
            onAddHoliday={handleAddHoliday}
            onDeleteHoliday={handleDeleteHoliday}
            onResetYearHolidays={handleResetYearHolidays}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav className="fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden">
        <div className="grid grid-cols-4">
          {navItems.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold transition ${
                  active ? 'text-blue-600' : 'text-slate-500'
                }`}
              >
                <div className="relative">
                  {item.icon}
                  {item.badge !== undefined && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 rounded-full px-1 text-[9px] font-extrabold text-white ${
                        item.key === 'annual' ? 'bg-red-500' : 'bg-amber-500'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Cohort Add/Edit Modal */}
      {modalOpen && (
        <CohortModal
          cohort={editingCohort}
          initialDate={modalInitDate}
          initialRoom={modalInitRoom}
          teams={workspace.teams}
          leaves={workspace.leaves}
          settings={workspace.settings}
          onClose={() => {
            setModalOpen(false);
            setEditingCohort(null);
          }}
          onSave={handleSaveCohort}
          onDelete={handleDeleteCohort}
        />
      )}

      {/* Edit-Only Passcode Modal */}
      {passModalOpen && (
        <div
          className="fixed top-0 right-0 bottom-0 left-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => {
            pendingCommitRef.current = null;
            setPassModalOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleUnlockPasscode(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">편집 권한 확인</h2>
                  <p className="text-[11px] text-slate-500">
                    조회는 자유롭고, 수정/저장 시에만 1회 입력합니다.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  pendingCommitRef.current = null;
                  setPassModalOpen(false);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="password"
              value={passInput}
              onChange={(e) => setPassInput(e.target.value)}
              placeholder="센터 공용 비밀번호 입력"
              autoFocus
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            {passError && <p className="mt-2 text-xs font-semibold text-red-600">{passError}</p>}

            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  pendingCommitRef.current = null;
                  setPassModalOpen(false);
                }}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
              >
                <Unlock className="h-3.5 w-3.5" /> 확인 후 저장
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reassign Confirmation Modal (safety gate for all reassign actions) */}
      {pendingReassign && (
        <ConfirmReassignModal
          request={pendingReassign}
          onCancel={() => setPendingReassign(null)}
        />
      )}

      {/* Toast Banner */}
      {toast && (
        <div className="fixed right-4 bottom-20 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg md:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
