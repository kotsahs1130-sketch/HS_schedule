import {
  ALL_LEGAL_SUBTYPES,
  classifyLegalSubType,
  Cohort,
  CourseCategory,
  LegalSubType,
  Team,
} from '../types/schedule';

export type PeriodMode = 'cutoff' | 'range';

export interface LegalSubTypeStat {
  subType: LegalSubType;
  periodDays: number;
  annualDays: number;
  progressPct: number;
  periodTrainees: number;
  annualTrainees: number;
  completedCohorts: number;
  activeCohorts: number;
  annualCohorts: number;
}

export interface CategoryPeriodStat {
  category: CourseCategory;
  periodDays: number;
  annualDays: number;
  progressPct: number;
  periodTrainees: number;
  annualTrainees: number;
  completedCohorts: number;
  activeCohorts: number;
  annualCohorts: number;
}

export interface TeamPeriodStat {
  teamId: string;
  teamName: string;
  color: Team['color'];
  periodDays: number;
  annualDays: number;
  sharePct: number;
  busDays: number;
  busCohorts: number;
  mergedTaxiDays: number;
  soloTaxiDays: number;
  weekendDays: number;
  beopjeongDays: number;
  beopjeongBreakdown: Record<LegalSubType, number>;
  ilgiDays: number;
  dislikedDays: number;
  otherShortDays: number;
  periodTrainees: number;
}

export interface PeriodProgressSummary {
  mode: PeriodMode;
  startDate: string;
  endDate: string;
  annualTotalDays: number;
  annualTotalTrainees: number;
  annualTotalCohorts: number;
  periodDays: number;
  periodTrainees: number;
  completedCohorts: number;
  inProgressCohorts: number;
  touchedCohorts: number;
  remainingDays: number;
  remainingTrainees: number;
  remainingCohorts: number;
  daysProgressPct: number;
  traineesProgressPct: number;
  cohortsProgressPct: number;
  byCategory: CategoryPeriodStat[];
  legalBreakdown: LegalSubTypeStat[];
  byTeam: TeamPeriodStat[];
}

function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10; // 1 decimal place
}

export function computePeriodProgress(
  cohorts: Cohort[],
  teams: Team[],
  mode: PeriodMode,
  startDate: string,
  endDate: string,
  dislikedCategories: CourseCategory[] = ['법정', '일기'],
): PeriodProgressSummary {
  const safeStart = startDate <= endDate ? startDate : endDate;
  const safeEnd = endDate >= startDate ? endDate : startDate;
  const dislikedSet = new Set<CourseCategory>(dislikedCategories);

  let annualTotalDays = 0;
  let annualTotalTrainees = 0;
  const annualTotalCohorts = cohorts.length;

  let periodDays = 0;
  let periodTrainees = 0;
  let completedCohorts = 0;
  let inProgressCohorts = 0;
  let touchedCohorts = 0;

  const catMap = new Map<CourseCategory, CategoryPeriodStat>();
  const ensureCat = (category: CourseCategory): CategoryPeriodStat => {
    let cur = catMap.get(category);
    if (!cur) {
      cur = {
        category,
        periodDays: 0,
        annualDays: 0,
        progressPct: 0,
        periodTrainees: 0,
        annualTrainees: 0,
        completedCohorts: 0,
        activeCohorts: 0,
        annualCohorts: 0,
      };
      catMap.set(category, cur);
    }
    return cur;
  };

  const legalMap = new Map<LegalSubType, LegalSubTypeStat>();
  for (const sub of ALL_LEGAL_SUBTYPES) {
    legalMap.set(sub, {
      subType: sub,
      periodDays: 0,
      annualDays: 0,
      progressPct: 0,
      periodTrainees: 0,
      annualTrainees: 0,
      completedCohorts: 0,
      activeCohorts: 0,
      annualCohorts: 0,
    });
  }

  const createEmptyLegalRec = (): Record<LegalSubType, number> => ({
    택시: 0,
    화물: 0,
    '택시+화물': 0,
    버스: 0,
    미지정: 0,
  });

  const teamStatMap = new Map<string, TeamPeriodStat>();
  const teamBusCohortSets = new Map<string, Set<string>>();
  for (const t of teams) {
    teamStatMap.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      color: t.color,
      periodDays: 0,
      annualDays: 0,
      sharePct: 0,
      busDays: 0,
      busCohorts: 0,
      mergedTaxiDays: 0,
      soloTaxiDays: 0,
      weekendDays: 0,
      beopjeongDays: 0,
      beopjeongBreakdown: createEmptyLegalRec(),
      ilgiDays: 0,
      dislikedDays: 0,
      otherShortDays: 0,
      periodTrainees: 0,
    });
    teamBusCohortSets.set(t.id, new Set());
  }

  for (const c of cohorts) {
    const sortedDates = [...c.dates].sort();
    const len = sortedDates.length;
    if (len === 0) continue;

    const firstDate = sortedDates[0];
    const lastDate = sortedDates[len - 1];
    const isBus = c.category === '버신10' || c.category === '버신5';

    const inRangeDates = sortedDates.filter((d) => d >= safeStart && d <= safeEnd);
    const inCount = inRangeDates.length;

    annualTotalDays += len;
    annualTotalTrainees += c.trainees * len;

    const catStat = ensureCat(c.category);
    catStat.annualDays += len;
    catStat.annualTrainees += c.trainees * len;
    catStat.annualCohorts += 1;

    const legalSub = c.category === '법정' ? classifyLegalSubType(c.label) : null;
    if (legalSub) {
      const ls = legalMap.get(legalSub)!;
      ls.annualDays += len;
      ls.annualTrainees += c.trainees * len;
      ls.annualCohorts += 1;
    }

    if (inCount > 0) {
      touchedCohorts += 1;
      periodDays += inCount;
      periodTrainees += c.trainees * inCount;

      catStat.periodDays += inCount;
      catStat.periodTrainees += c.trainees * inCount;

      if (legalSub) {
        const ls = legalMap.get(legalSub)!;
        ls.periodDays += inCount;
        ls.periodTrainees += c.trainees * inCount;
      }

      if (mode === 'cutoff') {
        if (lastDate <= safeEnd) {
          completedCohorts += 1;
          catStat.completedCohorts += 1;
          if (legalSub) legalMap.get(legalSub)!.completedCohorts += 1;
        } else if (firstDate <= safeEnd) {
          inProgressCohorts += 1;
          catStat.activeCohorts += 1;
          if (legalSub) legalMap.get(legalSub)!.activeCohorts += 1;
        }
      } else {
        if (firstDate >= safeStart && lastDate <= safeEnd) {
          completedCohorts += 1;
          catStat.completedCohorts += 1;
          if (legalSub) legalMap.get(legalSub)!.completedCohorts += 1;
        } else {
          inProgressCohorts += 1;
          catStat.activeCohorts += 1;
          if (legalSub) legalMap.get(legalSub)!.activeCohorts += 1;
        }
      }
    }

    // Per-team annual & period tally (respecting single-day overrides)
    for (const d of sortedDates) {
      const effTeamId = c.dayOverrides?.[d] ?? c.teamId;
      if (!effTeamId) continue;
      const ts = teamStatMap.get(effTeamId);
      if (!ts) continue;

      ts.annualDays += 1;
      if (d >= safeStart && d <= safeEnd) {
        ts.periodDays += 1;
        ts.periodTrainees += c.trainees;
        if (isBus) {
          ts.busDays += 1;
          teamBusCohortSets.get(effTeamId)?.add(c.id);
        } else if (c.category === '택양') {
          if (c.isMergedTaxi) ts.mergedTaxiDays += 1;
          else ts.soloTaxiDays += 1;
        } else if (c.isWeekend) {
          ts.weekendDays += 1;
        } else if (c.category !== '법정' && c.category !== '일기') {
          ts.otherShortDays += 1;
        }
        if (c.category === '법정') {
          ts.beopjeongDays += 1;
          if (legalSub) {
            ts.beopjeongBreakdown[legalSub] = (ts.beopjeongBreakdown[legalSub] ?? 0) + 1;
          }
        }
        if (c.category === '일기') ts.ilgiDays += 1;
        if (dislikedSet.has(c.category)) ts.dislikedDays += 1;
      }
    }
  }

  const byCategory = Array.from(catMap.values())
    .map((item) => ({
      ...item,
      progressPct: pct(item.periodDays, item.annualDays),
    }))
    .sort((a, b) => b.annualDays - a.annualDays);

  const legalBreakdown = ALL_LEGAL_SUBTYPES.map((sub) => {
    const item = legalMap.get(sub)!;
    return {
      ...item,
      progressPct: pct(item.periodDays, item.annualDays),
    };
  }).filter((x) => x.annualDays > 0 || x.subType !== '미지정');

  const totalAssignedPeriodDays = Array.from(teamStatMap.values()).reduce(
    (s, t) => s + t.periodDays,
    0,
  );

  const byTeam = teams.map((t) => {
    const ts = teamStatMap.get(t.id)!;
    return {
      ...ts,
      busCohorts: teamBusCohortSets.get(t.id)?.size ?? 0,
      sharePct: pct(ts.periodDays, totalAssignedPeriodDays),
    };
  });

  const remainingDays = Math.max(0, annualTotalDays - periodDays);
  const remainingTrainees = Math.max(0, annualTotalTrainees - periodTrainees);
  const remainingCohorts = Math.max(0, annualTotalCohorts - completedCohorts);

  return {
    mode,
    startDate: safeStart,
    endDate: safeEnd,
    annualTotalDays,
    annualTotalTrainees,
    annualTotalCohorts,
    periodDays,
    periodTrainees,
    completedCohorts,
    inProgressCohorts,
    touchedCohorts,
    remainingDays,
    remainingTrainees,
    remainingCohorts,
    daysProgressPct: pct(periodDays, annualTotalDays),
    traineesProgressPct: pct(periodTrainees, annualTotalTrainees),
    cohortsProgressPct: pct(completedCohorts, annualTotalCohorts),
    byCategory,
    legalBreakdown,
    byTeam,
  };
}
