import {
  ALL_LEGAL_SUBTYPES,
  classifyLegalSubType,
  Cohort,
  ConflictItem,
  COURSE_CATEGORIES,
  CourseCategory,
  LeaveEntry,
  LegalSubType,
  RoomId,
  ROOMS,
  ScheduleSettings,
  Team,
  TeamFairnessStats,
} from '../types/schedule';
import { getActiveMembers } from '../data/default2027';
import { getMonthIndex, isDateInRange, parseDateISO } from '../utils/dateUtils';

export const DEFAULT_DISLIKED_CATEGORIES: CourseCategory[] = ['법정', '일기'];

export function getDislikedCategories(settings: ScheduleSettings): CourseCategory[] {
  if (Array.isArray(settings.dislikedCategories)) {
    return settings.dislikedCategories;
  }
  return DEFAULT_DISLIKED_CATEGORIES;
}

function createEmptyCategoryRecord(): Record<CourseCategory, number> {
  const rec = {} as Record<CourseCategory, number>;
  for (const cat of COURSE_CATEGORIES) rec[cat] = 0;
  return rec;
}

function createEmptyLegalRecord(): Record<LegalSubType, number> {
  const rec = {} as Record<LegalSubType, number>;
  for (const sub of ALL_LEGAL_SUBTYPES) rec[sub] = 0;
  return rec;
}

export function isBusCourse(category: CourseCategory): boolean {
  return category === '버신10' || category === '버신5';
}

export function getRequiredStaff(category: CourseCategory, settings: ScheduleSettings): number {
  return settings.minStaff[category] ?? 1;
}

export interface DailyStaffAvailability {
  total: number;
  absent: number;
  available: number;
  absentNames: string[];
}

export function getTeamAvailabilityOnDate(
  team: Team,
  date: string,
  leaves: LeaveEntry[],
  settings: ScheduleSettings,
): DailyStaffAvailability {
  const activeMembers = getActiveMembers(team);
  const activeIds = new Set(activeMembers.map((m) => m.id));
  const absentMemberIds = new Set<string>();
  const absentNames: string[] = [];

  for (const leave of leaves) {
    if (leave.teamId !== team.id) continue;
    if (!activeIds.has(leave.memberId)) continue;
    if (!isDateInRange(date, leave.startDate, leave.endDate)) continue;
    if (!settings.countHalfDayAsAbsent && leave.type.startsWith('반차')) continue;

    if (!absentMemberIds.has(leave.memberId)) {
      absentMemberIds.add(leave.memberId);
      const member = activeMembers.find((m) => m.id === leave.memberId);
      absentNames.push(member ? member.name.trim() : leave.memberName);
    }
  }

  const total = activeMembers.length;
  const absent = absentMemberIds.size;
  return {
    total,
    absent,
    available: Math.max(0, total - absent),
    absentNames,
  };
}

function diffDays(dateA: string, dateB: string): number {
  const ms = parseDateISO(dateB).getTime() - parseDateISO(dateA).getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

function getCohortPriority(c: Cohort): number {
  if (c.category === '버신10') return 0;
  if (c.category === '버신5') return 1;
  if (c.category === '택양' && c.isMergedTaxi) return 2;
  if (c.category === '택양') return 3;
  if (c.isWeekend) return 4;
  if (c.category === '버심') return 5;
  if (c.category === '택경') return 6;
  return 7;
}

function sortCohortsForScheduling(list: Cohort[]): Cohort[] {
  return [...list].sort((a, b) => {
    const startA = a.dates[0] ?? '9999-12-31';
    const startB = b.dates[0] ?? '9999-12-31';
    if (startA !== startB) return startA.localeCompare(startB);
    const pDiff = getCohortPriority(a) - getCohortPriority(b);
    if (pDiff !== 0) return pDiff;
    if (b.dates.length !== a.dates.length) return b.dates.length - a.dates.length;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Automatically detects merged taxi pairs (2 taxi courses with identical dates)
 * and assigns rooms according to 화성체험센터 rules:
 * - 1·2강의실: 택시 합반 (2개 과정 동시 배치)
 * - 관제동: 버스양성 1순위 (고용 기수 우선)
 * - 4강의실: 버스양성 2순위 (일반/두번째 기수) 또는 단기
 * - 3강의실: 추가 택양(3번째 반) 및 단기과정
 */
export function assignRoomsAutomatically(
  cohorts: Cohort[],
  options?: { fromDate?: string; toDate?: string; preserveLocked?: boolean },
): Cohort[] {
  const preserveLocked = options?.preserveLocked ?? true;
  const fromDate = options?.fromDate;
  const toDate = options?.toDate;

  const cloned = cohorts.map((c) => ({ ...c, dates: [...c.dates].sort() }));
  const roomBusy = new Map<RoomId, Set<string>>();
  for (const r of ROOMS) roomBusy.set(r, new Set());

  const isTarget = (c: Cohort): boolean => {
    if (preserveLocked && c.locked) return false;
    const start = c.dates[0] ?? '';
    if (fromDate && start < fromDate) return false;
    if (toDate && start > toDate) return false;
    return true;
  };

  // Mark preserved cohorts first
  for (const c of cloned) {
    if (!isTarget(c)) {
      const set = roomBusy.get(c.room);
      if (set) c.dates.forEach((d) => set.add(d));
    }
  }

  // Group target taxi courses by exact date signature to identify 합반 pairs
  const targets = sortCohortsForScheduling(cloned.filter(isTarget));
  const taxiByDateKey = new Map<string, Cohort[]>();
  for (const c of targets) {
    if ((c.category === '택양' || (c.category === '택경' && c.isWeekend)) && c.dates.length > 0) {
      const key = `${c.category}|${c.dates.join(',')}`;
      const arr = taxiByDateKey.get(key) ?? [];
      arr.push(c);
      taxiByDateKey.set(key, arr);
    }
  }

  // Mark pairs of 2 identical-date taxi courses as merged taxi (1·2강의실)
  const mergedRole = new Map<string, 'A' | 'B'>();
  for (const group of taxiByDateKey.values()) {
    if (group.length >= 2) {
      group[0].isMergedTaxi = true;
      group[1].isMergedTaxi = true;
      mergedRole.set(group[0].id, 'A');
      mergedRole.set(group[1].id, 'B');
      for (let i = 2; i < group.length; i++) {
        group[i].isMergedTaxi = false;
      }
    } else if (group.length === 1 && !group[0].manualOverride) {
      group[0].isMergedTaxi = false;
    }
  }

  const canUseRoom = (room: RoomId, dates: string[]): boolean => {
    const busy = roomBusy.get(room)!;
    return dates.every((d) => !busy.has(d));
  };

  const occupyRoom = (room: RoomId, dates: string[]) => {
    const busy = roomBusy.get(room)!;
    dates.forEach((d) => busy.add(d));
  };

  for (const c of targets) {
    let preference: RoomId[];
    const role = mergedRole.get(c.id);

    if (role === 'A') {
      preference = ['1강의실', '2강의실', '3강의실', '4강의실', '관제동'];
    } else if (role === 'B') {
      preference = ['2강의실', '1강의실', '3강의실', '4강의실', '관제동'];
    } else if (isBusCourse(c.category)) {
      const isPrimaryBus = c.label.includes('고용') || c.category === '버신5';
      preference = isPrimaryBus
        ? ['관제동', '4강의실', '3강의실', '2강의실', '1강의실']
        : ['4강의실', '관제동', '3강의실', '2강의실', '1강의실'];
    } else if (c.category === '택양') {
      preference = ['3강의실', '1강의실', '2강의실', '4강의실', '관제동'];
    } else {
      // 단기 과정 (법정, 일기, 버심, 버기, 화기, 평일 택경 등)
      preference = ['3강의실', '4강의실', '1강의실', '2강의실', '관제동'];
    }

    const chosen = preference.find((r) => canUseRoom(r, c.dates)) ?? preference[0];
    c.room = chosen;
    occupyRoom(chosen, c.dates);
  }

  return cloned;
}

export interface AutoAssignOptions {
  /** Only reassign unlocked cohorts whose start date >= fromDate */
  fromDate?: string;
  /** Only reassign unlocked cohorts whose start date <= toDate */
  toDate?: string;
  /** Keep locked cohorts unchanged (default: true) */
  preserveLocked?: boolean;
  /** Also re-run room assignment rules on unlocked cohorts (default: false) */
  reassignRooms?: boolean;
}

interface TeamTracker {
  team: Team;
  activeCount: number;
  busyDates: Set<string>;
  totalDays: number;
  totalCohorts: number;
  busCohorts: number;
  busDays: number;
  mergedTaxiCohorts: number;
  weekendCohorts: number;
  dislikedDays: number;
  dislikedCohorts: number;
  categoryDays: Record<CourseCategory, number>;
  monthlyDays: number[];
  lastBusEndDate: string | null;
  lastMergedEndDate: string | null;
  lastWeekendEndDate: string | null;
  lastDislikedEndDate: string | null;
  lastCategory: CourseCategory | null;
}

/**
 * Core Fair Scheduling & Re-assignment Engine
 * - Preserves locked cohorts and cohorts outside [fromDate, toDate], while factoring their workload into fairness!
 * - Prevents consecutive bus assignments for the same team.
 * - Rotates 1·2강의실 merged taxi & weekend 택경 evenly across teams.
 * - Respects team member leaves & course minimum staffing; tries whole-cohort swap first, then single-day substitute.
 */
export function runAutoAssign(
  cohorts: Cohort[],
  teams: Team[],
  leaves: LeaveEntry[],
  settings: ScheduleSettings,
  options?: AutoAssignOptions,
): Cohort[] {
  const preserveLocked = options?.preserveLocked ?? true;
  const fromDate = options?.fromDate;
  const toDate = options?.toDate;

  let working = options?.reassignRooms
    ? assignRoomsAutomatically(cohorts, { fromDate, toDate, preserveLocked })
    : cohorts.map((c) => ({
        ...c,
        dates: [...c.dates].sort(),
        dayOverrides: c.dayOverrides ? { ...c.dayOverrides } : undefined,
      }));

  // Active teams (teams with at least 1 non-blank member; if none have members, fall back to all teams)
  const activeTeams = teams.filter((t) => getActiveMembers(t).length > 0);
  const poolTeams = activeTeams.length > 0 ? activeTeams : teams;
  if (poolTeams.length === 0) return working;

  const isTarget = (c: Cohort): boolean => {
    if (preserveLocked && c.locked) return false;
    const start = c.dates[0] ?? '';
    if (fromDate && start < fromDate) return false;
    if (toDate && start > toDate) return false;
    return true;
  };

  const dislikedList = getDislikedCategories(settings);
  const dislikedSet = new Set<CourseCategory>(dislikedList);
  const balanceDisliked = settings.balanceDislikedCourses !== false && dislikedSet.size > 0;

  // Initialize trackers for every team in pool
  const trackers = new Map<string, TeamTracker>();
  for (const team of poolTeams) {
    trackers.set(team.id, {
      team,
      activeCount: getActiveMembers(team).length,
      busyDates: new Set<string>(),
      totalDays: 0,
      totalCohorts: 0,
      busCohorts: 0,
      busDays: 0,
      mergedTaxiCohorts: 0,
      weekendCohorts: 0,
      dislikedDays: 0,
      dislikedCohorts: 0,
      categoryDays: createEmptyCategoryRecord(),
      monthlyDays: Array(12).fill(0),
      lastBusEndDate: null,
      lastMergedEndDate: null,
      lastWeekendEndDate: null,
      lastDislikedEndDate: null,
      lastCategory: null,
    });
  }

  const recordCohortOnTracker = (tr: TeamTracker, c: Cohort) => {
    c.dates.forEach((d) => {
      tr.busyDates.add(d);
      const m = getMonthIndex(d);
      if (m >= 0 && m < 12) tr.monthlyDays[m] += 1;
    });
    tr.totalDays += c.dates.length;
    tr.totalCohorts += 1;
    tr.categoryDays[c.category] = (tr.categoryDays[c.category] ?? 0) + c.dates.length;
    const endDate = c.dates[c.dates.length - 1] ?? null;

    if (isBusCourse(c.category)) {
      tr.busCohorts += 1;
      tr.busDays += c.dates.length;
      if (endDate && (!tr.lastBusEndDate || endDate > tr.lastBusEndDate)) {
        tr.lastBusEndDate = endDate;
      }
    }
    if (c.isMergedTaxi) {
      tr.mergedTaxiCohorts += 1;
      if (endDate && (!tr.lastMergedEndDate || endDate > tr.lastMergedEndDate)) {
        tr.lastMergedEndDate = endDate;
      }
    }
    if (c.isWeekend) {
      tr.weekendCohorts += 1;
      if (endDate && (!tr.lastWeekendEndDate || endDate > tr.lastWeekendEndDate)) {
        tr.lastWeekendEndDate = endDate;
      }
    }
    if (dislikedSet.has(c.category)) {
      tr.dislikedDays += c.dates.length;
      tr.dislikedCohorts += 1;
      if (endDate && (!tr.lastDislikedEndDate || endDate > tr.lastDislikedEndDate)) {
        tr.lastDislikedEndDate = endDate;
      }
    }
    tr.lastCategory = c.category;
  };

  // Seed preserved cohorts chronologically first
  const preserved = sortCohortsForScheduling(working.filter((c) => !isTarget(c)));
  for (const c of preserved) {
    if (c.teamId && trackers.has(c.teamId)) {
      recordCohortOnTracker(trackers.get(c.teamId)!, c);
    }
  }

  // Clear assignments on target cohorts before reassigning
  const targetList = sortCohortsForScheduling(working.filter(isTarget));
  for (const c of targetList) {
    c.teamId = null;
    c.dayOverrides = undefined;
    c.understaffedDates = undefined;
  }

  const allTrackers = Array.from(trackers.values());

  // Assign each target cohort sequentially
  for (const cohort of targetList) {
    if (cohort.dates.length === 0) continue;
    const startDate = cohort.dates[0];
    const startMonth = getMonthIndex(startDate);
    const reqStaff = getRequiredStaff(cohort.category, settings);

    // Filter teams that have ZERO date overlap (no double booking)
    const freeTrackers = allTrackers.filter((tr) =>
      cohort.dates.every((d) => !tr.busyDates.has(d)),
    );

    if (freeTrackers.length === 0) {
      cohort.teamId = null;
      continue;
    }

    // Check staffing availability per date for each free team
    const evaluated = freeTrackers.map((tr) => {
      const understaffedDates: string[] = [];
      let totalSlack = 0;
      for (const d of cohort.dates) {
        const av = getTeamAvailabilityOnDate(tr.team, d, leaves, settings);
        if (av.available < reqStaff) {
          understaffedDates.push(d);
        } else {
          totalSlack += av.available - reqStaff;
        }
      }
      return { tr, understaffedDates, totalSlack };
    });

    // Prefer teams with 0 understaffed days; otherwise teams with fewest understaffed days
    const minUnderstaffed = Math.min(...evaluated.map((e) => e.understaffedDates.length));
    const candidates = evaluated.filter((e) => e.understaffedDates.length === minUnderstaffed);

    // Compute baseline minimums across all trackers for relative fairness scoring
    const minTotalDays = Math.min(...allTrackers.map((t) => t.totalDays));
    const minMonthlyDays = Math.min(...allTrackers.map((t) => t.monthlyDays[startMonth] ?? 0));
    const minBusCohorts = Math.min(...allTrackers.map((t) => t.busCohorts));
    const minBusDays = Math.min(...allTrackers.map((t) => t.busDays));
    const minMerged = Math.min(...allTrackers.map((t) => t.mergedTaxiCohorts));
    const minWeekend = Math.min(...allTrackers.map((t) => t.weekendCohorts));
    const minTotalCohorts = Math.min(...allTrackers.map((t) => t.totalCohorts));
    const minDislikedDays = Math.min(...allTrackers.map((t) => t.dislikedDays));
    const minThisCatDays = Math.min(...allTrackers.map((t) => t.categoryDays[cohort.category] ?? 0));

    let bestCandidate = candidates[0];
    let bestScore = Infinity;

    for (const cand of candidates) {
      const tr = cand.tr;
      let score = 0;

      // 1. Bus rotation & anti-consecutive rule
      if (isBusCourse(cohort.category)) {
        score += (tr.busCohorts - minBusCohorts) * 1400;
        score += (tr.busDays - minBusDays) * 90;

        if (settings.avoidConsecutiveBus && tr.lastBusEndDate) {
          const gap = diffDays(tr.lastBusEndDate, startDate);
          if (gap <= 7) {
            score += 25000; // strongly forbid back-to-back bus cohorts
          } else if (gap <= 14) {
            score += 6000; // prefer at least 2 weeks cooldown if possible
          } else if (gap <= 21) {
            score += 1400;
          }
        }
      }

      // 2. Weekend (주말 택경) rotation - high fairness priority
      if (cohort.isWeekend && settings.rotateWeekend) {
        score += (tr.weekendCohorts - minWeekend) * 3500;
        if (cohort.isMergedTaxi && settings.rotateMergedTaxi) {
          score += (tr.mergedTaxiCohorts - minMerged) * 450;
        }
        if (tr.lastWeekendEndDate) {
          const gap = diffDays(tr.lastWeekendEndDate, startDate);
          if (gap <= 40) score += 600;
        }
      }

      // 3. Disliked courses (법정, 일기 등 기피 교육) equal rotation across all teams
      if (balanceDisliked && dislikedSet.has(cohort.category)) {
        score += (tr.dislikedDays - minDislikedDays) * 2400;
        score += ((tr.categoryDays[cohort.category] ?? 0) - minThisCatDays) * 1100;
        if (tr.lastDislikedEndDate) {
          const gap = diffDays(tr.lastDislikedEndDate, startDate);
          if (gap <= 7) score += 900;
          else if (gap <= 14) score += 320;
        }
      }

      // 4. Merged taxi (1·2강의실 합반) rotation (weekday pairs)
      if (cohort.isMergedTaxi && !cohort.isWeekend && settings.rotateMergedTaxi) {
        score += (tr.mergedTaxiCohorts - minMerged) * 1200;
        if (tr.lastMergedEndDate) {
          const gap = diffDays(tr.lastMergedEndDate, startDate);
          if (gap <= 7) score += 300;
          else if (gap <= 14) score += 100;
        }
      }

      // 5. Overall annual & monthly workload balance
      score += (tr.totalDays - minTotalDays) * 55;
      score += ((tr.monthlyDays[startMonth] ?? 0) - minMonthlyDays) * 45;
      score += (tr.totalCohorts - minTotalCohorts) * 12;

      // 6. Mild category variety preference
      if (tr.lastCategory === cohort.category) {
        score += 22;
      }

      // 6. Small tie-breaker favoring teams with more spare headcount on leave-heavy days
      score -= Math.min(cand.totalSlack, 10) * 0.5;

      // Deterministic tie-breaker by team id
      if (score < bestScore) {
        bestScore = score;
        bestCandidate = cand;
      }
    }

    cohort.teamId = bestCandidate.tr.team.id;
    if (bestCandidate.understaffedDates.length > 0) {
      cohort.understaffedDates = bestCandidate.understaffedDates;
    }
    recordCohortOnTracker(bestCandidate.tr, cohort);
  }

  // Post-pass Whole-Week Swap Optimizer:
  // Swaps all unlocked Mon~Fri non-bus cohorts within a single week between two teams
  // whenever it strictly improves fairness across merged taxi, disliked courses (법정·일기), and totalDays!
  if (allTrackers.length >= 2) {
    const getWeekMondayKey = (dateStr: string): string => {
      const dt = parseDateISO(dateStr);
      const dow = dt.getDay();
      const diff = dow === 0 ? -6 : 1 - dow;
      dt.setDate(dt.getDate() + diff);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    };

    const weekSet = new Set<string>();
    for (const c of targetList) {
      if (!c.isWeekend && c.dates.length > 0) {
        weekSet.add(getWeekMondayKey(c.dates[0]));
      }
    }
    const weeks = Array.from(weekSet).sort();

    // Map weekMonday -> dates (Mon..Fri)
    const weekDatesMap = new Map<string, Set<string>>();
    for (const wMon of weeks) {
      const s = new Set<string>();
      const base = parseDateISO(wMon);
      for (let i = 0; i < 5; i++) {
        const cur = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
        s.add(
          `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(
            cur.getDate(),
          ).padStart(2, '0')}`,
        );
      }
      weekDatesMap.set(wMon, s);
    }

    const computeFairnessCost = () => {
      const days = allTrackers.map((t) => t.totalDays);
      const merged = allTrackers.map((t) => t.mergedTaxiCohorts);
      const disliked = allTrackers.map((t) => t.dislikedDays);
      const dSpread = Math.max(...days) - Math.min(...days);
      const mSpread = Math.max(...merged) - Math.min(...merged);
      const xSpread = Math.max(...disliked) - Math.min(...disliked);
      const sumSq = (arr: number[]) => {
        const avg = arr.reduce((a, b) => a + b, 0) / arr.length;
        return arr.reduce((s, v) => s + (v - avg) * (v - avg), 0);
      };
      return (
        (settings.rotateMergedTaxi ? mSpread * 3000 + sumSq(merged) * 400 : 0) +
        (balanceDisliked ? xSpread * 3000 + sumSq(disliked) * 400 : 0) +
        Math.max(0, dSpread - 8) * 2000 +
        sumSq(days) * 15
      );
    };

    const targetIdSet = new Set(targetList.map((c) => c.id));

    for (let iter = 0; iter < 50; iter++) {
      let bestCost = computeFairnessCost();
      let bestSwap: {
        trA: TeamTracker;
        trB: TeamTracker;
        cohortsA: Cohort[];
        cohortsB: Cohort[];
      } | null = null;

      for (const wMon of weeks) {
        const wDates = weekDatesMap.get(wMon)!;

        // Collect all weekday cohorts overlapping this week per team
        const teamWeekCohorts = new Map<string, { list: Cohort[]; swappable: boolean }>();
        for (const tr of allTrackers) {
          teamWeekCohorts.set(tr.team.id, { list: [], swappable: true });
        }

        for (const c of working) {
          if (!c.teamId || !teamWeekCohorts.has(c.teamId)) continue;
          if (!c.dates.some((d) => wDates.has(d))) continue;
          const entry = teamWeekCohorts.get(c.teamId)!;
          // If cohort is locked, outside targetList, bus, weekend, or extends outside this Mon~Fri week, this team can't swap this week
          if (
            !targetIdSet.has(c.id) ||
            c.locked ||
            isBusCourse(c.category) ||
            c.isWeekend ||
            !c.dates.every((d) => wDates.has(d))
          ) {
            entry.swappable = false;
          } else {
            entry.list.push(c);
          }
        }

        const swappableTeams = allTrackers.filter(
          (tr) => teamWeekCohorts.get(tr.team.id)?.swappable,
        );

        for (let i = 0; i < swappableTeams.length; i++) {
          for (let j = i + 1; j < swappableTeams.length; j++) {
            const trA = swappableTeams[i];
            const trB = swappableTeams[j];
            const listA = teamWeekCohorts.get(trA.team.id)!.list;
            const listB = teamWeekCohorts.get(trB.team.id)!.list;
            if (listA.length === 0 && listB.length === 0) continue;

            // Check staffing availability for both teams after swap
            const okA = listB.every((c) => {
              const req = getRequiredStaff(c.category, settings);
              return c.dates.every(
                (d) => getTeamAvailabilityOnDate(trA.team, d, leaves, settings).available >= req,
              );
            });
            if (!okA) continue;
            const okB = listA.every((c) => {
              const req = getRequiredStaff(c.category, settings);
              return c.dates.every(
                (d) => getTeamAvailabilityOnDate(trB.team, d, leaves, settings).available >= req,
              );
            });
            if (!okB) continue;

            // Compute deltas
            const sumStats = (list: Cohort[]) => ({
              days: list.reduce((s, c) => s + c.dates.length, 0),
              merged: list.filter((c) => c.isMergedTaxi).length,
              disliked: list.reduce(
                (s, c) => s + (dislikedSet.has(c.category) ? c.dates.length : 0),
                0,
              ),
            });
            const sA = sumStats(listA);
            const sB = sumStats(listB);
            if (sA.days === sB.days && sA.merged === sB.merged && sA.disliked === sB.disliked) {
              continue;
            }

            // Temporarily apply to evaluate objective
            trA.totalDays += sB.days - sA.days;
            trB.totalDays += sA.days - sB.days;
            trA.mergedTaxiCohorts += sB.merged - sA.merged;
            trB.mergedTaxiCohorts += sA.merged - sB.merged;
            trA.dislikedDays += sB.disliked - sA.disliked;
            trB.dislikedDays += sA.disliked - sB.disliked;

            const cost = computeFairnessCost();

            // Revert temporary counters
            trA.totalDays -= sB.days - sA.days;
            trB.totalDays -= sA.days - sB.days;
            trA.mergedTaxiCohorts -= sB.merged - sA.merged;
            trB.mergedTaxiCohorts -= sA.merged - sB.merged;
            trA.dislikedDays -= sB.disliked - sA.disliked;
            trB.dislikedDays -= sA.disliked - sB.disliked;

            if (cost < bestCost - 1e-6) {
              bestCost = cost;
              bestSwap = { trA, trB, cohortsA: listA, cohortsB: listB };
            }
          }
        }
      }

      if (!bestSwap) break;

      const { trA, trB, cohortsA, cohortsB } = bestSwap;
      for (const c of cohortsA) {
        c.dates.forEach((d) => trA.busyDates.delete(d));
        c.teamId = trB.team.id;
      }
      for (const c of cohortsB) {
        c.dates.forEach((d) => trB.busyDates.delete(d));
        c.teamId = trA.team.id;
      }
      for (const c of cohortsA) c.dates.forEach((d) => trB.busyDates.add(d));
      for (const c of cohortsB) c.dates.forEach((d) => trA.busyDates.add(d));

      const sA = {
        days: cohortsA.reduce((s, c) => s + c.dates.length, 0),
        merged: cohortsA.filter((c) => c.isMergedTaxi).length,
        disliked: cohortsA.reduce(
          (s, c) => s + (dislikedSet.has(c.category) ? c.dates.length : 0),
          0,
        ),
      };
      const sB = {
        days: cohortsB.reduce((s, c) => s + c.dates.length, 0),
        merged: cohortsB.filter((c) => c.isMergedTaxi).length,
        disliked: cohortsB.reduce(
          (s, c) => s + (dislikedSet.has(c.category) ? c.dates.length : 0),
          0,
        ),
      };
      trA.totalDays += sB.days - sA.days;
      trB.totalDays += sA.days - sB.days;
      trA.mergedTaxiCohorts += sB.merged - sA.merged;
      trB.mergedTaxiCohorts += sA.merged - sB.merged;
      trA.dislikedDays += sB.disliked - sA.disliked;
      trB.dislikedDays += sA.disliked - sB.disliked;
    }
  }

  // Second pass: for any cohort with understaffedDates, try to find a single-day substitute/support team!
  working = refreshUnderstaffedAndSubstitutes(working, poolTeams, leaves, settings, true);

  return working;
}

/**
 * Re-evaluates understaffed dates for all cohorts (even after manual leave edits without full re-assign)
 * and optionally populates single-day substitute teams when a primary team is understaffed on a specific day.
 */
export function refreshUnderstaffedAndSubstitutes(
  cohorts: Cohort[],
  teams: Team[],
  leaves: LeaveEntry[],
  settings: ScheduleSettings,
  autoFillSubstitutes = false,
): Cohort[] {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const busyByDate = new Map<string, Set<string>>();

  for (const c of cohorts) {
    if (!c.teamId) continue;
    for (const d of c.dates) {
      const effectiveTeamId = c.dayOverrides?.[d] ?? c.teamId;
      let set = busyByDate.get(d);
      if (!set) {
        set = new Set();
        busyByDate.set(d, set);
      }
      set.add(effectiveTeamId);
    }
  }

  return cohorts.map((c) => {
    if (!c.teamId || !teamMap.has(c.teamId)) {
      return { ...c, understaffedDates: undefined };
    }
    const reqStaff = getRequiredStaff(c.category, settings);
    const primaryTeam = teamMap.get(c.teamId)!;
    const overrides = c.dayOverrides ? { ...c.dayOverrides } : {};
    const understaffed: string[] = [];

    for (const d of c.dates) {
      const primaryAv = getTeamAvailabilityOnDate(primaryTeam, d, leaves, settings);
      if (primaryAv.available < reqStaff) {
        // Check if an existing override team covers this day
        const existingSubId = overrides[d];
        if (existingSubId && teamMap.has(existingSubId)) {
          const subAv = getTeamAvailabilityOnDate(teamMap.get(existingSubId)!, d, leaves, settings);
          if (subAv.available >= reqStaff) {
            continue;
          }
        }

        if (autoFillSubstitutes) {
          const busySet = busyByDate.get(d) ?? new Set();
          const subTeam = teams.find(
            (t) =>
              t.id !== primaryTeam.id &&
              !busySet.has(t.id) &&
              getTeamAvailabilityOnDate(t, d, leaves, settings).available >= reqStaff,
          );
          if (subTeam) {
            overrides[d] = subTeam.id;
            busySet.add(subTeam.id);
            busyByDate.set(d, busySet);
            continue;
          }
        }

        understaffed.push(d);
      } else if (overrides[d] && !c.manualOverride) {
        // Primary team is fine now; remove stale auto-override
        delete overrides[d];
      }
    }

    return {
      ...c,
      dayOverrides: Object.keys(overrides).length > 0 ? overrides : undefined,
      understaffedDates: understaffed.length > 0 ? understaffed : undefined,
    };
  });
}

/**
 * Computes comprehensive fairness statistics & detects scheduling conflicts.
 */
export function analyzeSchedule(
  cohorts: Cohort[],
  teams: Team[],
  leaves: LeaveEntry[],
  settings: ScheduleSettings,
): { stats: TeamFairnessStats[]; conflicts: ConflictItem[] } {
  const statsMap = new Map<string, TeamFairnessStats>();
  const teamMap = new Map<string, Team>();
  const dislikedSet = new Set<CourseCategory>(getDislikedCategories(settings));

  for (const t of teams) {
    teamMap.set(t.id, t);
    statsMap.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      activeMemberCount: getActiveMembers(t).length,
      totalDays: 0,
      totalCohorts: 0,
      totalTrainees: 0,
      busCohorts: 0,
      busDays: 0,
      mergedTaxiCohorts: 0,
      mergedTaxiDays: 0,
      soloTaxiDays: 0,
      weekendCohorts: 0,
      weekendDays: 0,
      beopjeongDays: 0,
      beopjeongBreakdown: createEmptyLegalRecord(),
      ilgiDays: 0,
      dislikedDays: 0,
      dislikedCohorts: 0,
      shortCourseDays: 0,
      otherShortDays: 0,
      categoryDays: createEmptyCategoryRecord(),
      categoryCohorts: createEmptyCategoryRecord(),
      understaffedCount: 0,
      monthlyDays: Array(12).fill(0),
      monthlyBusDays: Array(12).fill(0),
    });
  }

  const conflicts: ConflictItem[] = [];
  const teamDateMap = new Map<string, Cohort[]>(); // `${teamId}|${date}` -> cohorts
  const roomDateMap = new Map<string, Cohort[]>(); // `${room}|${date}` -> cohorts
  const busCohortsByTeam = new Map<string, Cohort[]>();

  for (const c of cohorts) {
    const reqStaff = getRequiredStaff(c.category, settings);

    if (!c.teamId) {
      conflicts.push({
        id: `unassigned-${c.id}`,
        severity: 'warning',
        type: 'unassigned',
        date: c.dates[0] ?? '',
        cohortId: c.id,
        cohortLabel: `${c.category} ${c.label}`.trim(),
        message: `담당 팀이 배정되지 않았습니다 (${c.dates[0] ?? '날짜 없음'}).`,
      });
    } else if (statsMap.has(c.teamId)) {
      const st = statsMap.get(c.teamId)!;
      st.totalCohorts += 1;
      st.categoryCohorts[c.category] = (st.categoryCohorts[c.category] ?? 0) + 1;
      if (isBusCourse(c.category)) {
        st.busCohorts += 1;
        const arr = busCohortsByTeam.get(c.teamId) ?? [];
        arr.push(c);
        busCohortsByTeam.set(c.teamId, arr);
      }
      if (c.isMergedTaxi) st.mergedTaxiCohorts += 1;
      if (c.isWeekend) st.weekendCohorts += 1;
      if (dislikedSet.has(c.category)) st.dislikedCohorts += 1;
    }

    for (const d of c.dates) {
      // Room booking check
      const rKey = `${c.room}|${d}`;
      const rArr = roomDateMap.get(rKey) ?? [];
      rArr.push(c);
      roomDateMap.set(rKey, rArr);

      // Effective team for this day
      const effTeamId = c.dayOverrides?.[d] ?? c.teamId;
      if (!effTeamId) continue;

      const tKey = `${effTeamId}|${d}`;
      const tArr = teamDateMap.get(tKey) ?? [];
      tArr.push(c);
      teamDateMap.set(tKey, tArr);

      const st = statsMap.get(effTeamId);
      const team = teamMap.get(effTeamId);
      if (st && team) {
        st.totalDays += 1;
        st.totalTrainees += c.trainees;
        st.categoryDays[c.category] = (st.categoryDays[c.category] ?? 0) + 1;
        const m = getMonthIndex(d);
        if (m >= 0 && m < 12) {
          st.monthlyDays[m] += 1;
          if (isBusCourse(c.category)) st.monthlyBusDays[m] += 1;
        }
        if (isBusCourse(c.category)) {
          st.busDays += 1;
        } else if (c.category === '택양') {
          if (c.isMergedTaxi) st.mergedTaxiDays += 1;
          else st.soloTaxiDays += 1;
        } else if (c.isWeekend) {
          st.weekendDays += 1;
        } else {
          st.shortCourseDays += 1;
          if (c.category !== '법정' && c.category !== '일기') {
            st.otherShortDays += 1;
          }
        }
        if (c.category === '법정') {
          st.beopjeongDays += 1;
          const sub = classifyLegalSubType(c.label);
          st.beopjeongBreakdown[sub] = (st.beopjeongBreakdown[sub] ?? 0) + 1;
        }
        if (c.category === '일기') st.ilgiDays += 1;
        if (dislikedSet.has(c.category)) st.dislikedDays += 1;

        const av = getTeamAvailabilityOnDate(team, d, leaves, settings);
        if (av.available < reqStaff) {
          st.understaffedCount += 1;
          conflicts.push({
            id: `staff-${c.id}-${d}`,
            severity: 'error',
            type: 'understaffed',
            date: d,
            cohortId: c.id,
            cohortLabel: `${c.category} ${c.label}`.trim(),
            teamId: effTeamId,
            message: `${d} ${team.name} 가용 인원 부족 (${av.available}명 / 최소 ${reqStaff}명 필요${
              av.absentNames.length > 0 ? `, 근태: ${av.absentNames.join(', ')}` : ''
            })`,
          });
        }
      }
    }
  }

  // Detect team double bookings
  for (const [key, list] of teamDateMap.entries()) {
    if (list.length > 1) {
      const [teamId, date] = key.split('|');
      const teamName = teamMap.get(teamId)?.name ?? teamId;
      conflicts.push({
        id: `tdup-${key}`,
        severity: 'error',
        type: 'team_double_booked',
        date,
        cohortId: list[0].id,
        cohortLabel: list.map((x) => `${x.category} ${x.label}`).join(' / '),
        teamId,
        message: `${date} ${teamName} 중복 배정 (${list.map((x) => `${x.category} ${x.label}`).join(', ')})`,
      });
    }
  }

  // Detect room double bookings
  for (const [key, list] of roomDateMap.entries()) {
    if (list.length > 1) {
      const [room, date] = key.split('|');
      conflicts.push({
        id: `rdup-${key}`,
        severity: 'warning',
        type: 'room_double_booked',
        date,
        cohortId: list[0].id,
        cohortLabel: list.map((x) => `${x.category} ${x.label}`).join(' / '),
        message: `${date} ${room} 중복 배치 (${list.map((x) => `${x.category} ${x.label}`).join(', ')})`,
      });
    }
  }

  // Detect consecutive bus assignments
  if (settings.avoidConsecutiveBus) {
    for (const [teamId, list] of busCohortsByTeam.entries()) {
      const sorted = sortCohortsForScheduling(list);
      const teamName = teamMap.get(teamId)?.name ?? teamId;
      for (let i = 1; i < sorted.length; i++) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        const prevEnd = prev.dates[prev.dates.length - 1];
        const currStart = curr.dates[0];
        if (prevEnd && currStart && diffDays(prevEnd, currStart) <= 5) {
          conflicts.push({
            id: `cbus-${prev.id}-${curr.id}`,
            severity: 'warning',
            type: 'consecutive_bus',
            date: currStart,
            cohortId: curr.id,
            cohortLabel: `${curr.category} ${curr.label}`.trim(),
            teamId,
            message: `${teamName} 버스양성과정 연속 배정 (${prev.label} 종료 직후 ${curr.label} 시작)`,
          });
        }
      }
    }
  }

  conflicts.sort((a, b) => a.date.localeCompare(b.date));

  return {
    stats: teams.map((t) => statsMap.get(t.id)!),
    conflicts,
  };
}
