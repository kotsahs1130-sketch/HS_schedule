import { describe, expect, it } from 'vitest';
import { createInitialWorkspace } from '../data/default2027';
import { runAutoAssign } from '../engine/scheduler';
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
});
