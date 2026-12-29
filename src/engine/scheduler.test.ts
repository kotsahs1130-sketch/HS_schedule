import { describe, expect, it } from 'vitest';
import { createInitialWorkspace, getActiveMembers } from '../data/default2027';
import { analyzeSchedule, runAutoAssign } from './scheduler';

describe('2027 화성체험센터 스케줄러 검증', () => {
  it('2027년 기본 데이터 총 교육인원이 엑셀 예약실적관리(32,146명)와 정확히 일치한다', () => {
    const ws = createInitialWorkspace();
    const totalTrainees = ws.cohorts.reduce((sum, c) => sum + c.trainees * c.dates.length, 0);
    expect(totalTrainees).toBe(32146);
  });

  it('빈칸 팀원 이름을 무시하고 실제 인원수(예: 2명)만 정확히 계산한다', () => {
    const ws = createInitialWorkspace();
    ws.teams[0].members = [
      { id: 'a', name: '홍길동' },
      { id: 'b', name: '   ' },
      { id: 'c', name: '김철수' },
      { id: 'd', name: '' },
    ];
    expect(getActiveMembers(ws.teams[0])).toHaveLength(2);
  });

  it('전체 자동배정 시 중복배정·연속버스·강의실충돌 없이 5개 팀에 균등 배정된다', () => {
    const ws = createInitialWorkspace();
    const assigned = runAutoAssign(ws.cohorts, ws.teams, ws.leaves, ws.settings, {
      preserveLocked: true,
      reassignRooms: false,
    });
    const { stats, conflicts } = analyzeSchedule(assigned, ws.teams, ws.leaves, ws.settings);

    const errors = conflicts.filter((c) => c.severity === 'error');
    const consecutiveBus = conflicts.filter((c) => c.type === 'consecutive_bus');
    const unassigned = conflicts.filter((c) => c.type === 'unassigned');

    expect(errors).toHaveLength(0);
    expect(consecutiveBus).toHaveLength(0);
    expect(unassigned).toHaveLength(0);

    // Check fairness spread across 5 teams
    const days = stats.map((s) => s.totalDays);
    const busCounts = stats.map((s) => s.busCohorts);
    const mergedCounts = stats.map((s) => s.mergedTaxiCohorts);
    const weekendCounts = stats.map((s) => s.weekendCohorts);

    expect(Math.max(...days) - Math.min(...days)).toBeLessThanOrEqual(10);
    expect(Math.max(...busCounts) - Math.min(...busCounts)).toBeLessThanOrEqual(2);
    expect(Math.max(...mergedCounts) - Math.min(...mergedCounts)).toBeLessThanOrEqual(2);
    expect(Math.max(...weekendCounts) - Math.min(...weekendCounts)).toBeLessThanOrEqual(1);
  });

  it('휴가 입력 후 재배정 시 인원 부족 팀을 피해서 다른 팀으로 교체한다', () => {
    const ws = createInitialWorkspace();
    // 1팀을 2명으로 설정하고 2027-01-18에 1명 휴가 -> 가용 1명 < 최소 2명(버신10/택양)
    ws.teams[0].members = [
      { id: 'm-1-1', name: '김팀장' },
      { id: 'm-1-2', name: '이교수' },
      { id: 'm-1-3', name: '' },
    ];
    ws.leaves.push({
      id: 'lv-1',
      teamId: 'team-1',
      memberId: 'm-1-2',
      memberName: '이교수',
      startDate: '2027-01-18',
      endDate: '2027-01-19',
      type: '연차',
    });

    const assigned = runAutoAssign(ws.cohorts, ws.teams, ws.leaves, ws.settings);
    const jan18Cohorts = assigned.filter((c) => c.dates.includes('2027-01-18'));
    const team1OnJan18 = jan18Cohorts.filter(
      (c) => (c.dayOverrides?.['2027-01-18'] ?? c.teamId) === 'team-1',
    );
    // 1/18에는 4개 과정(택양 3 + 버신10 1)만 있으므로 1팀을 완전히 제외할 수 있어야 함!
    expect(team1OnJan18).toHaveLength(0);
  });

  it('일정 수정 후 이후 일정 균등 재배정 시 이전 일정과 잠금 일정은 유지하고 이후만 균등 재배정한다', () => {
    const ws = createInitialWorkspace();
    const initial = runAutoAssign(ws.cohorts, ws.teams, ws.leaves, ws.settings);

    // 1월~3월 일정 스냅샷
    const beforeApr = initial
      .filter((c) => c.dates[0] < '2027-04-01')
      .map((c) => ({ id: c.id, teamId: c.teamId }));

    // 4월 첫 버신10의 팀을 3월 이월 일정과 겹치지 않는 다른 팀으로 수동 변경 후 잠금
    const targetIdx = initial.findIndex((c) => c.dates[0] >= '2027-04-01' && c.category === '버신10');
    const targetCohort = initial[targetIdx];
    const carryoverBusy = new Set(
      initial
        .filter((c) => c.dates[0] < '2027-04-01' && c.dates.some((d) => targetCohort.dates.includes(d)))
        .map((c) => c.teamId),
    );
    const manualTeamId =
      ws.teams.find((t) => t.id !== targetCohort.teamId && !carryoverBusy.has(t.id))?.id ??
      'team-5';
    initial[targetIdx] = { ...targetCohort, teamId: manualTeamId, locked: true };

    const reassigned = runAutoAssign(initial, ws.teams, ws.leaves, ws.settings, {
      fromDate: '2027-04-01',
      preserveLocked: true,
    });

    // 4월 이전 일정은 그대로 유지되어야 함
    const afterBeforeApr = reassigned
      .filter((c) => c.dates[0] < '2027-04-01')
      .map((c) => ({ id: c.id, teamId: c.teamId }));
    expect(afterBeforeApr).toEqual(beforeApr);

    // 잠금된 4월 버신10은 수동 지정한 팀 유지
    expect(reassigned[targetIdx].teamId).toBe(manualTeamId);

    // 전체 공정성 및 무충돌 유지
    const { conflicts } = analyzeSchedule(reassigned, ws.teams, ws.leaves, ws.settings);
    expect(conflicts.filter((c) => c.severity === 'error')).toHaveLength(0);
  });
});
