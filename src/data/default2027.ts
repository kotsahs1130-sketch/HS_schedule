import {
  Cohort,
  CourseCategory,
  RoomId,
  ScheduleSettings,
  Team,
  TeamMember,
  WorkspaceState,
} from '../types/schedule';
import { expandDateRange } from '../utils/dateUtils';

export const HOLIDAYS_2027: Record<string, string> = {
  '2027-01-01': '신정',
  '2027-02-07': '설날',
  '2027-02-08': '설날 연휴',
  '2027-02-09': '대체휴일',
  '2027-03-01': '삼일절',
  '2027-05-03': '대체휴일',
  '2027-05-05': '어린이날',
  '2027-05-13': '부처님오신날',
  '2027-06-06': '현충일',
  '2027-07-01': '창립기념일',
  '2027-07-17': '제헌절',
  '2027-07-19': '대체휴일',
  '2027-08-15': '광복절',
  '2027-08-16': '대체휴일',
  '2027-09-14': '추석 연휴',
  '2027-09-15': '추석',
  '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절',
  '2027-10-04': '대체휴일',
  '2027-10-09': '한글날',
  '2027-10-11': '대체휴일',
  '2027-12-25': '크리스마스',
  '2027-12-27': '대체휴일',
};

export const DEFAULT_SETTINGS: ScheduleSettings = {
  year: 2027,
  minStaff: {
    택양: 2,
    택경: 2,
    버신10: 2,
    버신5: 2,
    버심: 2,
    법정: 1,
    버기: 1,
    일기: 1,
    화기: 1,
    에코: 1,
    기타: 1,
  },
  countHalfDayAsAbsent: true,
  avoidConsecutiveBus: true,
  rotateMergedTaxi: true,
  rotateWeekend: true,
  balanceDislikedCourses: true,
  dislikedCategories: ['법정', '일기'],
  centerPasscode: '1130',
};

export const DEFAULT_TEAMS: Team[] = [
  {
    id: 'team-1',
    name: '1팀',
    color: 'blue',
    members: [
      { id: 'm-1-1', name: '1팀장', role: '팀장' },
      { id: 'm-1-2', name: '1팀원A', role: '교수' },
      { id: 'm-1-3', name: '1팀원B', role: '교수' },
      { id: 'm-1-4', name: '', role: '교수' },
    ],
  },
  {
    id: 'team-2',
    name: '2팀',
    color: 'emerald',
    members: [
      { id: 'm-2-1', name: '2팀장', role: '팀장' },
      { id: 'm-2-2', name: '2팀원A', role: '교수' },
      { id: 'm-2-3', name: '2팀원B', role: '교수' },
      { id: 'm-2-4', name: '', role: '교수' },
    ],
  },
  {
    id: 'team-3',
    name: '3팀',
    color: 'amber',
    members: [
      { id: 'm-3-1', name: '3팀장', role: '팀장' },
      { id: 'm-3-2', name: '3팀원A', role: '교수' },
      { id: 'm-3-3', name: '3팀원B', role: '교수' },
      { id: 'm-3-4', name: '', role: '교수' },
    ],
  },
  {
    id: 'team-4',
    name: '4팀',
    color: 'violet',
    members: [
      { id: 'm-4-1', name: '4팀장', role: '팀장' },
      { id: 'm-4-2', name: '4팀원A', role: '교수' },
      { id: 'm-4-3', name: '4팀원B', role: '교수' },
      { id: 'm-4-4', name: '', role: '교수' },
    ],
  },
  {
    id: 'team-5',
    name: '5팀',
    color: 'rose',
    members: [
      { id: 'm-5-1', name: '5팀장', role: '팀장' },
      { id: 'm-5-2', name: '5팀원A', role: '교수' },
      { id: 'm-5-3', name: '5팀원B', role: '교수' },
      { id: 'm-5-4', name: '', role: '교수' },
    ],
  },
];

/** Utility: ignores blank/whitespace-only member names */
export function getActiveMembers(team: Team): TeamMember[] {
  return team.members.filter((m) => m.name.trim().length > 0);
}

/**
 * 휴가 간략 표기 이름을 결정합니다.
 * 1순위: 팀원이 직접 지정한 간략표기(shortName, 예: 강주/강지)
 * 2순위: 전체 팀원 중 같은 성(첫 글자)이 2명 이상이면 자동으로 앞 2글자 사용
 * 3순위: 성이 겹치지 않는 한글 2~4글자 이름은 성(1글자) 사용
 */
export function resolveMemberShortName(
  memberId: string | undefined,
  fallbackName: string,
  teams: Team[],
): string {
  const allActive = teams.flatMap((t) => getActiveMembers(t));
  const matched =
    (memberId ? allActive.find((m) => m.id === memberId) : undefined) ??
    allActive.find((m) => m.name.trim() === fallbackName.trim());

  if (matched?.shortName && matched.shortName.trim().length > 0) {
    return matched.shortName.trim();
  }

  const trimmed = (matched?.name ?? fallbackName).trim();
  if (!trimmed) return '';

  if (/^[가-힣]{2,4}$/.test(trimmed)) {
    const surname = trimmed[0];
    const sameSurnameCount = allActive.filter((m) => {
      const n = m.name.trim();
      return /^[가-힣]{2,4}$/.test(n) && n[0] === surname;
    }).length;
    if (sameSurnameCount > 1) {
      return trimmed.slice(0, 2);
    }
    return surname;
  }

  return trimmed;
}

interface RawCohortSeed {
  category: CourseCategory;
  label: string;
  dates: string[];
  trainees: number;
  room: RoomId;
  isMergedTaxi?: boolean;
  isWeekend?: boolean;
}

function wd(start: string, end: string): string[] {
  return expandDateRange(start, end, true);
}

function raw(start: string, end: string): string[] {
  return expandDateRange(start, end, false);
}

/**
 * 2027년 화성체험센터 연간 교육일정 (업로드된 27년 1~12월 일정계획 엑셀 기준 100% 반영)
 */
export function buildDefault2027Cohorts(): Cohort[] {
  const seeds: RawCohortSeed[] = [];
  let taxiSeq = 1;

  const addMergedTaxiWeek = (mon: string, fri: string) => {
    const dates = wd(mon, fri);
    seeds.push({
      category: '택양',
      label: `${taxiSeq++}기(합반)`,
      dates,
      trainees: 32,
      room: '1강의실',
      isMergedTaxi: true,
    });
    seeds.push({
      category: '택양',
      label: `${taxiSeq++}기(합반)`,
      dates,
      trainees: 32,
      room: '2강의실',
      isMergedTaxi: true,
    });
  };

  const addThirdTaxi = (dates: string[]) => {
    seeds.push({
      category: '택양',
      label: `${taxiSeq++}기`,
      dates,
      trainees: 32,
      room: '3강의실',
      isMergedTaxi: false,
    });
  };

  const addWeekendTakgyeong = (sat: string, sun: string, num: number) => {
    const dates = [sat, sun];
    seeds.push({
      category: '택경',
      label: `주말 ${num}-1반(합반)`,
      dates,
      trainees: 32,
      room: '1강의실',
      isMergedTaxi: true,
      isWeekend: true,
    });
    seeds.push({
      category: '택경',
      label: `주말 ${num}-2반(합반)`,
      dates,
      trainees: 32,
      room: '2강의실',
      isMergedTaxi: true,
      isWeekend: true,
    });
  };

  const addBus10 = (label: string, start: string, end: string, trainees: number, room: RoomId) => {
    seeds.push({
      category: '버신10',
      label,
      dates: wd(start, end),
      trainees,
      room,
    });
  };

  const addBus5 = (label: string, start: string, end: string, trainees: number, room: RoomId) => {
    seeds.push({
      category: '버신5',
      label,
      dates: wd(start, end),
      trainees,
      room,
    });
  };

  const addShort = (
    category: CourseCategory,
    label: string,
    dates: string[],
    trainees: number,
    room: RoomId = '3강의실',
  ) => {
    seeds.push({ category, label, dates, trainees, room });
  };

  // ================= 1월 =================
  // 3주차 (1/11~15)
  addMergedTaxiWeek('2027-01-11', '2027-01-15');
  addThirdTaxi([...wd('2027-01-13', '2027-01-15'), ...wd('2027-01-18', '2027-01-19')]);
  addShort('법정', '화물', ['2027-01-14'], 32, '4강의실');

  // 4주차 (1/18~22)
  addMergedTaxiWeek('2027-01-18', '2027-01-22');
  addShort('택경', '평일 1기', ['2027-01-20', '2027-01-21'], 32, '3강의실');
  addBus10('고용 1기', '2027-01-18', '2027-01-29', 36, '관제동');

  // 5주차 (1/25~29)
  addMergedTaxiWeek('2027-01-25', '2027-01-29');
  addShort('법정', '택시', ['2027-01-25'], 32, '3강의실');
  addShort('택경', '평일 2기', ['2027-01-26', '2027-01-27'], 32, '3강의실');
  addShort('법정', '버스', ['2027-01-28'], 30, '3강의실');
  addBus10('고용 2기', '2027-01-25', '2027-02-05', 36, '4강의실');

  // ================= 2월 =================
  // 1주차 (2/1~5)
  addMergedTaxiWeek('2027-02-01', '2027-02-05');
  addShort('버심', '소방청1', ['2027-02-01', '2027-02-02'], 24, '3강의실');
  addShort('법정', '법정', ['2027-02-03'], 0, '3강의실');

  // 2주차 (2/10~12, 설연휴 뒤)
  addShort('택경', '평일 3기', ['2027-02-10', '2027-02-11'], 32, '1강의실');
  addShort('법정', '법정', ['2027-02-12'], 0, '1강의실');
  addThirdTaxi([...wd('2027-02-10', '2027-02-12'), ...wd('2027-02-15', '2027-02-16')]);
  addShort('버심', '소방청2', ['2027-02-11', '2027-02-12'], 24, '4강의실');

  // 3주차 (2/15~19)
  addMergedTaxiWeek('2027-02-15', '2027-02-19');
  addThirdTaxi([...wd('2027-02-17', '2027-02-19'), ...wd('2027-02-22', '2027-02-23')]);
  addBus10('고용 3기', '2027-02-15', '2027-02-26', 36, '관제동');
  addShort('버기', '전세버스연합회1', ['2027-02-17'], 30, '4강의실');

  // 4주차 (2/22~26)
  addMergedTaxiWeek('2027-02-22', '2027-02-26');
  addShort('택경', '평일 4기', ['2027-02-24', '2027-02-25'], 32, '3강의실');
  addShort('법정', '법정', ['2027-02-26'], 0, '3강의실');
  addBus10('일반 1기', '2027-02-22', '2027-03-05', 30, '4강의실');

  // ================= 3월 =================
  // 1주차 (3/1~5)
  addShort('법정', '법정', ['2027-03-02'], 0, '1강의실');
  addShort('법정', '법정', ['2027-03-03'], 0, '1강의실');
  addShort('일기', '이천시청', ['2027-03-04'], 32, '1강의실');
  addShort('버심', '소방청3', ['2027-03-04', '2027-03-05'], 24, '2강의실');
  addThirdTaxi([...wd('2027-03-03', '2027-03-05'), ...wd('2027-03-08', '2027-03-09')]);
  addBus10('고용 4기', '2027-03-01', '2027-03-12', 36, '관제동');

  // 2주차 (3/8~12)
  addMergedTaxiWeek('2027-03-08', '2027-03-12');
  addThirdTaxi([...wd('2027-03-10', '2027-03-12'), ...wd('2027-03-15', '2027-03-16')]);
  addBus10('고용 5기', '2027-03-08', '2027-03-19', 36, '4강의실');

  // 3주차 (3/15~19)
  addMergedTaxiWeek('2027-03-15', '2027-03-19');
  addThirdTaxi([...wd('2027-03-17', '2027-03-19'), ...wd('2027-03-22', '2027-03-23')]);
  addBus10('고용 6기', '2027-03-15', '2027-03-26', 36, '관제동');

  // 4주차 (3/22~28)
  addMergedTaxiWeek('2027-03-22', '2027-03-26');
  addShort('법정', '법정', ['2027-03-24'], 0, '3강의실');
  addShort('일기', '테슬라코리아1(전기차)', ['2027-03-25'], 24, '3강의실');
  addBus10('일반 2기', '2027-03-22', '2027-04-02', 30, '4강의실');
  addWeekendTakgyeong('2027-03-27', '2027-03-28', 1);

  // 5주차 (3/29~4/2)
  addMergedTaxiWeek('2027-03-29', '2027-04-02');
  addShort('버심', '소방청4', ['2027-03-29', '2027-03-30'], 24, '3강의실');
  addBus10('고용 7기', '2027-03-29', '2027-04-09', 36, '관제동');

  // ================= 4월 =================
  // 2주차 (4/5~9)
  addMergedTaxiWeek('2027-04-05', '2027-04-09');
  addShort('법정', '법정', ['2027-04-05'], 0, '3강의실');
  addShort('일기', '성남시청', ['2027-04-06'], 32, '3강의실');
  addThirdTaxi([...wd('2027-04-07', '2027-04-09'), ...wd('2027-04-12', '2027-04-13')]);
  addBus10('일반 3기', '2027-04-05', '2027-04-16', 30, '4강의실');

  // 3주차 (4/12~16)
  addMergedTaxiWeek('2027-04-12', '2027-04-16');
  addThirdTaxi([...wd('2027-04-14', '2027-04-16'), ...wd('2027-04-19', '2027-04-20')]);
  addBus10('고용 8기', '2027-04-12', '2027-04-23', 36, '관제동');

  // 4주차 (4/19~25)
  addMergedTaxiWeek('2027-04-19', '2027-04-23');
  addThirdTaxi([...wd('2027-04-21', '2027-04-23'), ...wd('2027-04-26', '2027-04-27')]);
  addBus10('일반 4기', '2027-04-19', '2027-04-30', 30, '4강의실');
  addWeekendTakgyeong('2027-04-24', '2027-04-25', 2);

  // 5주차 (4/26~30)
  addMergedTaxiWeek('2027-04-26', '2027-04-30');
  addShort('일기', '테슬라코리아2(전기차)', ['2027-04-28'], 24, '3강의실');
  addShort('법정', '법정', ['2027-04-29'], 0, '3강의실');
  addShort('법정', '법정', ['2027-04-30'], 0, '3강의실');
  addBus5('버신5 1기', '2027-04-26', '2027-04-30', 36, '관제동');

  // ================= 5월 =================
  // 1주차 (5/6~7)
  addShort('버심', '소방청5', ['2027-05-06', '2027-05-07'], 24, '4강의실');
  addThirdTaxi([...wd('2027-05-06', '2027-05-07'), ...wd('2027-05-10', '2027-05-12')]);
  addShort('일기', '존슨앤존슨1', ['2027-05-07'], 30, '1강의실');

  // 2주차 (5/10~12)
  addShort('택경', '평일 5기', ['2027-05-10', '2027-05-11'], 32, '1강의실');
  addShort('법정', '법정', ['2027-05-12'], 0, '1강의실');
  addShort('버기', '버스공제조합1', ['2027-05-10'], 30, '4강의실');

  // 3주차 (5/17~18)
  addShort('택경', '평일 6기', ['2027-05-17', '2027-05-18'], 32, '1강의실');
  addShort('버심', '소방청6', ['2027-05-17', '2027-05-18'], 24, '3강의실');
  addShort('법정', '법정', ['2027-05-17'], 0, '4강의실');
  addShort('법정', '법정', ['2027-05-18'], 0, '4강의실');

  // 4주차 (5/24~28)
  addMergedTaxiWeek('2027-05-24', '2027-05-28');
  addThirdTaxi([...wd('2027-05-26', '2027-05-28'), ...wd('2027-05-31', '2027-06-01')]);
  addBus10('고용 9기', '2027-05-24', '2027-06-04', 36, '관제동');
  addShort('버기', '버스공제조합2', ['2027-05-24'], 30, '4강의실');
  addShort('일기', '테슬라코리아3(전기차)', ['2027-05-25'], 24, '4강의실');
  addShort('화기', '한국도로공사', ['2027-05-26'], 0, '4강의실');

  // 5주차 (5/31~6/4)
  addMergedTaxiWeek('2027-05-31', '2027-06-04');
  addBus10('일반 5기', '2027-05-31', '2027-06-11', 30, '4강의실');

  // ================= 6월 =================
  // 1주차 (6/1~4)
  addShort('법정', '법정', ['2027-06-02'], 0, '3강의실');
  addShort('일기', '전기차1', ['2027-06-03'], 0, '3강의실');

  // 2주차 (6/7~11)
  addMergedTaxiWeek('2027-06-07', '2027-06-11');
  addShort('법정', '법정', ['2027-06-08'], 0, '3강의실');
  addThirdTaxi([...wd('2027-06-09', '2027-06-11'), ...wd('2027-06-14', '2027-06-15')]);
  addBus10('고용 10기', '2027-06-07', '2027-06-18', 36, '관제동');

  // 3주차 (6/14~18)
  addMergedTaxiWeek('2027-06-14', '2027-06-18');
  addThirdTaxi([...wd('2027-06-16', '2027-06-18'), ...wd('2027-06-21', '2027-06-22')]);
  addBus10('일반 6기', '2027-06-14', '2027-06-25', 30, '4강의실');

  // 4주차 (6/21~27)
  addMergedTaxiWeek('2027-06-21', '2027-06-25');
  addThirdTaxi([...wd('2027-06-23', '2027-06-25'), ...wd('2027-06-28', '2027-06-29')]);
  addBus10('고용 11기', '2027-06-21', '2027-07-02', 36, '관제동');
  addWeekendTakgyeong('2027-06-26', '2027-06-27', 3);

  // 5주차 (6/28~7/2)
  addMergedTaxiWeek('2027-06-28', '2027-07-02');
  addShort('법정', '법정', ['2027-06-30'], 0, '3강의실');
  addBus10('일반 7기', '2027-06-28', '2027-07-09', 30, '4강의실');

  // ================= 7월 =================
  // 2주차 (7/5~9)
  addMergedTaxiWeek('2027-07-05', '2027-07-09');
  addShort('법정', '법정', ['2027-07-06'], 0, '3강의실');
  addThirdTaxi([...wd('2027-07-07', '2027-07-09'), ...wd('2027-07-12', '2027-07-13')]);
  addBus10('고용 12기', '2027-07-05', '2027-07-16', 36, '관제동');

  // 3주차 (7/12~16)
  addMergedTaxiWeek('2027-07-12', '2027-07-16');
  addShort('일기', '테슬라코리아4(전기차)', ['2027-07-14'], 24, '3강의실');
  addBus10('일반 8기', '2027-07-12', '2027-07-23', 30, '4강의실');

  // 4주차 (7/19~23)
  addShort('법정', '법정', ['2027-07-20'], 0, '3강의실');
  addShort('택경', '평일 7기', ['2027-07-21', '2027-07-22'], 32, '3강의실');
  addShort('법정', '법정', ['2027-07-23'], 0, '3강의실');
  addBus10('고용 13기', '2027-07-19', '2027-07-30', 36, '관제동');

  // 5주차 (7/26~30)
  addMergedTaxiWeek('2027-07-26', '2027-07-30');
  addBus10('일반 9기', '2027-07-26', '2027-08-06', 30, '4강의실');

  // ================= 8월 =================
  // 1주차 (8/2~6)
  addMergedTaxiWeek('2027-08-02', '2027-08-06');
  addBus10('고용 14기', '2027-08-02', '2027-08-13', 36, '관제동');

  // 2주차 (8/9~13)
  addMergedTaxiWeek('2027-08-09', '2027-08-13');
  addBus5('버신5 2기', '2027-08-09', '2027-08-13', 36, '4강의실');

  // 3주차 (8/16~20)
  addMergedTaxiWeek('2027-08-16', '2027-08-20');
  addThirdTaxi([...wd('2027-08-18', '2027-08-20'), ...wd('2027-08-23', '2027-08-24')]);
  addShort('택경', '평일 8기', ['2027-08-17', '2027-08-18'], 32, '4강의실');
  addShort('법정', '법정', ['2027-08-19'], 0, '4강의실');
  addShort('법정', '법정', ['2027-08-20'], 0, '4강의실');

  // 4주차 (8/23~27)
  addMergedTaxiWeek('2027-08-23', '2027-08-27');
  addThirdTaxi([...wd('2027-08-25', '2027-08-27'), ...wd('2027-08-30', '2027-08-31')]);
  addBus10('고용 15기', '2027-08-23', '2027-09-03', 36, '관제동');
  addShort('법정', '법정', ['2027-08-23'], 0, '4강의실');
  addShort('버기', '버스공제조합3', ['2027-08-24'], 30, '4강의실');
  addShort('버기', '전세버스연합회2', ['2027-08-25'], 30, '4강의실');

  // 5주차 (8/30~9/3)
  addMergedTaxiWeek('2027-08-30', '2027-09-03');
  addBus10('일반 10기', '2027-08-30', '2027-09-10', 30, '4강의실');

  // ================= 9월 =================
  // 1주차 (9/1~3)
  addThirdTaxi([...wd('2027-09-01', '2027-09-03'), ...wd('2027-09-06', '2027-09-07')]);

  // 2주차 (9/6~10)
  addMergedTaxiWeek('2027-09-06', '2027-09-10');
  addShort('법정', '법정', ['2027-09-08'], 0, '3강의실');
  addShort('법정', '법정', ['2027-09-09'], 0, '3강의실');
  addBus5('버신5 3기', '2027-09-06', '2027-09-10', 36, '관제동');

  // 3주차 (9/13~17): 추석 휴무

  // 4주차 (9/20~26)
  addMergedTaxiWeek('2027-09-20', '2027-09-24');
  addShort('일기', '테슬라코리아5(전기차)', ['2027-09-20'], 24, '3강의실');
  addShort('법정', '법정', ['2027-09-21'], 0, '3강의실');
  addThirdTaxi([...wd('2027-09-22', '2027-09-24'), ...wd('2027-09-27', '2027-09-28')]);
  addBus10('고용 16기', '2027-09-20', '2027-10-01', 36, '관제동');
  addShort('버기', '버스공제조합4', ['2027-09-22'], 30, '4강의실');
  addWeekendTakgyeong('2027-09-25', '2027-09-26', 4);

  // 5주차 (9/27~10/1)
  addMergedTaxiWeek('2027-09-27', '2027-10-01');
  addBus10('일반 11기', '2027-09-27', '2027-10-08', 30, '4강의실');

  // ================= 10월 =================
  // 2주차 (10/4~8)
  addShort('택경', '평일 9기', ['2027-10-05', '2027-10-06'], 32, '3강의실');
  addShort('버심', '소방청7', ['2027-10-07', '2027-10-08'], 24, '3강의실');
  addBus10('고용 17기', '2027-10-04', '2027-10-15', 36, '관제동');

  // 3주차 (10/11~15)
  addShort('법정', '법정', ['2027-10-12'], 0, '3강의실');
  addShort('버기', '버스공제조합5', ['2027-10-13'], 30, '1강의실');
  addShort('일기', '존슨앤존슨2', ['2027-10-15'], 30, '1강의실');
  addThirdTaxi([...wd('2027-10-13', '2027-10-15'), ...wd('2027-10-18', '2027-10-19')]);
  addBus10('일반 12기', '2027-10-11', '2027-10-22', 30, '4강의실');

  // 4주차 (10/18~22)
  addMergedTaxiWeek('2027-10-18', '2027-10-22');
  addThirdTaxi([...wd('2027-10-20', '2027-10-22'), ...wd('2027-10-25', '2027-10-26')]);
  addBus10('고용 18기', '2027-10-18', '2027-10-29', 36, '관제동');

  // 5주차 (10/25~29)
  addMergedTaxiWeek('2027-10-25', '2027-10-29');
  addShort('법정', '법정', ['2027-10-27'], 0, '3강의실');
  addShort('법정', '법정', ['2027-10-28'], 0, '3강의실');
  addShort('일기', '테슬라코리아6(전기차)', ['2027-10-29'], 24, '3강의실');
  addBus10('일반 13기', '2027-10-25', '2027-11-05', 30, '4강의실');

  // ================= 11월 =================
  // 1주차 (11/1~5)
  addMergedTaxiWeek('2027-11-01', '2027-11-05');
  addShort('버심', '소방청8', ['2027-11-01', '2027-11-02'], 24, '3강의실');
  addThirdTaxi([...wd('2027-11-03', '2027-11-05'), ...wd('2027-11-08', '2027-11-09')]);
  addBus10('고용 19기', '2027-11-01', '2027-11-12', 36, '관제동');

  // 2주차 (11/8~12)
  addMergedTaxiWeek('2027-11-08', '2027-11-12');
  addThirdTaxi([...wd('2027-11-10', '2027-11-12'), ...wd('2027-11-15', '2027-11-16')]);
  addBus10('일반 14기', '2027-11-08', '2027-11-19', 30, '4강의실');

  // 3주차 (11/15~19)
  addMergedTaxiWeek('2027-11-15', '2027-11-19');
  addShort('법정', '법정', ['2027-11-17'], 0, '3강의실');
  addShort('법정', '법정', ['2027-11-18'], 0, '3강의실');
  addBus10('고용 20기', '2027-11-15', '2027-11-26', 36, '관제동');

  // 4주차 (11/22~28)
  addMergedTaxiWeek('2027-11-22', '2027-11-26');
  addShort('버심', '소방청9', ['2027-11-22', '2027-11-23'], 24, '3강의실');
  addShort('버기', '전세버스연합회3', ['2027-11-24'], 30, '3강의실');
  addShort('일기', '전기차2', ['2027-11-25'], 0, '3강의실');
  addBus10('일반 15기', '2027-11-22', '2027-12-03', 30, '4강의실');
  addWeekendTakgyeong('2027-11-27', '2027-11-28', 5);

  // 5주차 (11/29~12/3)
  addMergedTaxiWeek('2027-11-29', '2027-12-03');
  addShort('법정', '법정', ['2027-11-30'], 0, '3강의실');
  addBus10('고용 21기', '2027-11-29', '2027-12-10', 36, '관제동');

  // ================= 12월 =================
  // 2주차 (12/6~10)
  addMergedTaxiWeek('2027-12-06', '2027-12-10');
  addBus10('일반 16기', '2027-12-06', '2027-12-17', 30, '4강의실');

  // 3주차 (12/13~17)
  addMergedTaxiWeek('2027-12-13', '2027-12-17');
  addShort('택경', '평일 10기', ['2027-12-13', '2027-12-14'], 32, '3강의실');
  addThirdTaxi([...wd('2027-12-15', '2027-12-17'), ...wd('2027-12-20', '2027-12-21')]);
  addBus5('버신5 4기', '2027-12-13', '2027-12-17', 36, '관제동');

  // 4주차 (12/20~24)
  addShort('택경', '평일 11기', ['2027-12-20', '2027-12-21'], 32, '1강의실');
  addShort('버심', '소방청10', ['2027-12-20', '2027-12-21'], 24, '4강의실');
  addShort('법정', '법정', ['2027-12-21'], 0, '2강의실');
  addShort('법정', '법정 1반', ['2027-12-22'], 0, '1강의실');
  addShort('법정', '법정 2반', ['2027-12-22'], 0, '2강의실');

  // Silence unused helper warning if raw isn't used directly
  void raw;

  return seeds.map((s, idx) => ({
    id: `c27-${String(idx + 1).padStart(3, '0')}`,
    category: s.category,
    label: s.label,
    dates: [...s.dates].sort(),
    trainees: s.trainees,
    room: s.room,
    isMergedTaxi: s.isMergedTaxi ?? false,
    isWeekend: s.isWeekend ?? false,
    teamId: null,
    locked: false,
  }));
}

export function createInitialWorkspace(): WorkspaceState {
  return {
    version: 1,
    year: 2027,
    teams: DEFAULT_TEAMS.map((t) => ({
      ...t,
      members: t.members.map((m) => ({ ...m })),
    })),
    leaves: [],
    cohorts: buildDefault2027Cohorts(),
    holidays: { ...HOLIDAYS_2027 },
    weeklyNotes: {},
    dailyNotes: {},
    settings: {
      ...DEFAULT_SETTINGS,
      minStaff: { ...DEFAULT_SETTINGS.minStaff },
    },
    updatedAt: new Date().toISOString(),
    updatedBy: '초기 설정',
  };
}
