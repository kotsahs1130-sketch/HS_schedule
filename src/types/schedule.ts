export type CourseCategory =
  | '택양'
  | '택경'
  | '버신10'
  | '버신5'
  | '버심'
  | '법정'
  | '버기'
  | '일기'
  | '화기'
  | '에코'
  | '기타';

export type RoomId = '1강의실' | '2강의실' | '3강의실' | '4강의실' | '관제동';

export const ROOMS: RoomId[] = ['1강의실', '2강의실', '3강의실', '4강의실', '관제동'];

export const COURSE_CATEGORIES: CourseCategory[] = [
  '택양',
  '택경',
  '버신10',
  '버신5',
  '버심',
  '법정',
  '버기',
  '일기',
  '화기',
  '에코',
  '기타',
];

export interface TeamMember {
  id: string;
  name: string;
  /** 간략 모드 휴가 표기용 별칭 (예: 강주, 강지). 비워두면 자동 계산 */
  shortName?: string;
  role?: string;
}

export type TeamColorKey = 'blue' | 'emerald' | 'amber' | 'violet' | 'rose' | 'cyan' | 'indigo' | 'teal';

export interface Team {
  id: string;
  name: string;
  color: TeamColorKey;
  members: TeamMember[];
}

export type LegalSubType = '택시' | '화물' | '택시+화물' | '버스' | '미지정';

export const LEGAL_SUBTYPES: Exclude<LegalSubType, '미지정'>[] = [
  '택시',
  '화물',
  '택시+화물',
  '버스',
];

export const ALL_LEGAL_SUBTYPES: LegalSubType[] = [
  '택시',
  '화물',
  '택시+화물',
  '버스',
  '미지정',
];

export function classifyLegalSubType(label: string): LegalSubType {
  const s = (label || '').replace(/\s+/g, '');
  const hasTaxi = s.includes('택시');
  const hasCargo = s.includes('화물');
  const hasBus = s.includes('버스');
  if (hasTaxi && hasCargo) return '택시+화물';
  if (hasTaxi) return '택시';
  if (hasCargo) return '화물';
  if (hasBus) return '버스';
  return '미지정';
}

export type LeaveType =
  | '연차'
  | '반차(오전)'
  | '반차(오후)'
  | '대체휴무'
  | '공가/출장'
  | '외근'
  | '교육/훈련'
  | '병가'
  | '기타';

export const LEAVE_TYPES: LeaveType[] = [
  '연차',
  '반차(오전)',
  '반차(오후)',
  '대체휴무',
  '공가/출장',
  '외근',
  '교육/훈련',
  '병가',
  '기타',
];

export interface LeaveEntry {
  id: string;
  teamId: string;
  memberId: string;
  memberName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  type: LeaveType;
  note?: string;
}

export interface Cohort {
  id: string;
  category: CourseCategory;
  label: string; // e.g. '고용 1기', '일반 2기', '소방청1', '합반 A', '화물'
  dates: string[]; // sorted YYYY-MM-DD
  trainees: number; // per-day trainees
  room: RoomId;
  isMergedTaxi?: boolean;
  isWeekend?: boolean;
  teamId: string | null;
  locked: boolean;
  manualOverride?: boolean;
  /** Date (YYYY-MM-DD) -> substitute teamId for a single understaffed day */
  dayOverrides?: Record<string, string>;
  /** Dates where assigned team is under minimum headcount */
  understaffedDates?: string[];
  notes?: string;
}

export interface MinStaffSettings {
  택양: number;
  택경: number;
  버신10: number;
  버신5: number;
  버심: number;
  법정: number;
  버기: number;
  일기: number;
  화기: number;
  에코: number;
  기타: number;
}

export interface ScheduleSettings {
  year: number;
  minStaff: MinStaffSettings;
  countHalfDayAsAbsent: boolean;
  avoidConsecutiveBus: boolean;
  rotateMergedTaxi: boolean;
  rotateWeekend: boolean;
  balanceDislikedCourses?: boolean;
  dislikedCategories?: CourseCategory[];
  centerPasscode?: string; // optional passcode for shared editing
}

export interface WorkspaceState {
  version: number;
  year: number;
  teams: Team[];
  leaves: LeaveEntry[];
  cohorts: Cohort[];
  holidays: Record<string, string>;
  /** Keyed by week's Monday ISO date (YYYY-MM-DD) -> weekly note in '휴가 및 특이사항' */
  weeklyNotes?: Record<string, string>;
  /** Keyed by ISO date (YYYY-MM-DD) -> short daily note shown inside calendar */
  dailyNotes?: Record<string, string>;
  settings: ScheduleSettings;
  updatedAt: string;
  updatedBy?: string;
}

export interface TeamFairnessStats {
  teamId: string;
  teamName: string;
  activeMemberCount: number;
  totalDays: number;
  totalCohorts: number;
  totalTrainees: number;
  busCohorts: number;
  busDays: number;
  mergedTaxiCohorts: number;
  mergedTaxiDays: number;
  soloTaxiDays: number;
  weekendCohorts: number;
  weekendDays: number;
  beopjeongDays: number;
  beopjeongBreakdown: Record<LegalSubType, number>;
  ilgiDays: number;
  dislikedDays: number;
  dislikedCohorts: number;
  shortCourseDays: number;
  otherShortDays: number;
  categoryDays: Record<CourseCategory, number>;
  categoryCohorts: Record<CourseCategory, number>;
  understaffedCount: number;
  monthlyDays: number[]; // index 0..11 for Jan..Dec
  monthlyBusDays: number[]; // index 0..11
}

export interface ConflictItem {
  id: string;
  severity: 'error' | 'warning';
  type: 'understaffed' | 'team_double_booked' | 'room_double_booked' | 'consecutive_bus' | 'unassigned';
  date: string;
  cohortId: string;
  cohortLabel: string;
  teamId?: string;
  message: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  workspaceId: string;
}
