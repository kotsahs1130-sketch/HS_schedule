import { describe, expect, it } from 'vitest';
import { classifyLegalSubType } from '../types/schedule';
import { createInitialWorkspace, resolveMemberShortName } from '../data/default2027';
import { analyzeSchedule, runAutoAssign } from '../engine/scheduler';
import { computePeriodProgress } from './periodStats';
import { getBuiltinKoreanHolidays, normalizeKoreanHolidayName } from './holidayService';

describe('periodStats & holidayService', () => {
  it('computes 100% progress when cutoff covers the full year', () => {
    const ws = createInitialWorkspace();
    ws.cohorts = runAutoAssign(ws.cohorts, ws.teams, ws.leaves, ws.settings, {
      preserveLocked: false,
    });
    const full = computePeriodProgress(ws.cohorts, ws.teams, 'cutoff', '2027-01-01', '2027-12-31');
    expect(full.daysProgressPct).toBe(100);
    expect(full.traineesProgressPct).toBe(100);
    expect(full.cohortsProgressPct).toBe(100);
    expect(full.remainingDays).toBe(0);
    expect(full.periodTrainees).toBe(32146);
  });

  it('computes partial cutoff progress and range stats accurately', () => {
    const ws = createInitialWorkspace();
    ws.cohorts = runAutoAssign(ws.cohorts, ws.teams, ws.leaves, ws.settings, {
      preserveLocked: false,
    });
    const mid = computePeriodProgress(ws.cohorts, ws.teams, 'cutoff', '2027-01-01', '2027-06-30');
    expect(mid.daysProgressPct).toBeGreaterThan(35);
    expect(mid.daysProgressPct).toBeLessThan(65);
    expect(mid.periodDays + mid.remainingDays).toBe(mid.annualTotalDays);

    const q1 = computePeriodProgress(ws.cohorts, ws.teams, 'range', '2027-01-01', '2027-03-31');
    const q2 = computePeriodProgress(ws.cohorts, ws.teams, 'range', '2027-04-01', '2027-06-30');
    expect(q1.periodDays + q2.periodDays).toBe(mid.periodDays);
    expect(q1.periodTrainees + q2.periodTrainees).toBe(mid.periodTrainees);
  });

  it('normalizes Korean holiday names and provides builtin multi-year holidays', () => {
    expect(normalizeKoreanHolidayName('1월 1일')).toBe('신정');
    expect(normalizeKoreanHolidayName('기독탄신일')).toBe('성탄절');
    expect(normalizeKoreanHolidayName('설날 대체공휴일')).toBe('대체휴일');
    expect(getBuiltinKoreanHolidays(2027)['2027-07-01']).toBe('창립기념일');
    expect(getBuiltinKoreanHolidays(2028)['2028-03-01']).toBe('삼일절');
  });

  it('distinguishes duplicate surnames automatically and respects custom shortName', () => {
    const ws = createInitialWorkspace();
    ws.teams[0].members = [
      { id: 'k1', name: '강주현' },
      { id: 'k2', name: '강지훈' },
      { id: 'a1', name: '안철수' },
    ];
    // Duplicate surname auto-uses 2 characters
    expect(resolveMemberShortName('k1', '강주현', ws.teams)).toBe('강주');
    expect(resolveMemberShortName('k2', '강지훈', ws.teams)).toBe('강지');
    // Unique surname uses 1 character
    expect(resolveMemberShortName('a1', '안철수', ws.teams)).toBe('안');

    // Custom shortName overrides auto behavior
    ws.teams[0].members[0].shortName = '주현';
    expect(resolveMemberShortName('k1', '강주현', ws.teams)).toBe('주현');
  });

  it('balances disliked courses (법정, 일기) fairly across teams', () => {
    const ws = createInitialWorkspace();
    ws.cohorts = runAutoAssign(ws.cohorts, ws.teams, ws.leaves, ws.settings, {
      preserveLocked: false,
    });
    const { stats } = analyzeSchedule(ws.cohorts, ws.teams, ws.leaves, ws.settings);
    const dislikedDays = stats.map((s) => s.dislikedDays);
    const spread = Math.max(...dislikedDays) - Math.min(...dislikedDays);
    expect(spread).toBeLessThanOrEqual(2);
  });

  it('classifies legal education sub-types accurately (택시/화물/택시+화물/버스)', () => {
    expect(classifyLegalSubType('택시')).toBe('택시');
    expect(classifyLegalSubType('화물')).toBe('화물');
    expect(classifyLegalSubType('택시+화물')).toBe('택시+화물');
    expect(classifyLegalSubType('화물/택시 합반')).toBe('택시+화물');
    expect(classifyLegalSubType('버스')).toBe('버스');
    expect(classifyLegalSubType('법정')).toBe('미지정');
  });
});
