import { HOLIDAYS_2027 } from '../data/default2027';

/**
 * 2026~2030 대한민국 관공서 공휴일 + 대체공휴일 + 화성체험센터 창립기념일(7/1) 내장 백업
 * (오프라인 또는 기관 방화벽 환경에서도 즉시 표시)
 */
const BUILTIN_KOREAN_HOLIDAYS: Record<number, Record<string, string>> = {
  2026: {
    '2026-01-01': '신정',
    '2026-02-16': '설날 연휴',
    '2026-02-17': '설날',
    '2026-02-18': '설날 연휴',
    '2026-03-01': '삼일절',
    '2026-03-02': '대체휴일',
    '2026-05-05': '어린이날',
    '2026-05-24': '부처님오신날',
    '2026-05-25': '대체휴일',
    '2026-06-03': '지방선거',
    '2026-06-06': '현충일',
    '2026-07-01': '창립기념일',
    '2026-08-15': '광복절',
    '2026-08-17': '대체휴일',
    '2026-09-24': '추석 연휴',
    '2026-09-25': '추석',
    '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절',
    '2026-10-05': '대체휴일',
    '2026-10-09': '한글날',
    '2026-12-25': '성탄절',
  },
  2027: {
    '2027-02-06': '설날 연휴',
    ...HOLIDAYS_2027,
  },
  2028: {
    '2028-01-01': '신정',
    '2028-01-26': '설날 연휴',
    '2028-01-27': '설날',
    '2028-01-28': '설날 연휴',
    '2028-03-01': '삼일절',
    '2028-04-12': '국회의원선거',
    '2028-05-02': '부처님오신날',
    '2028-05-05': '어린이날',
    '2028-06-06': '현충일',
    '2028-07-01': '창립기념일',
    '2028-08-15': '광복절',
    '2028-10-02': '추석 연휴',
    '2028-10-03': '추석·개천절',
    '2028-10-04': '추석 연휴',
    '2028-10-05': '대체휴일',
    '2028-10-09': '한글날',
    '2028-12-25': '성탄절',
  },
  2029: {
    '2029-01-01': '신정',
    '2029-02-12': '설날 연휴',
    '2029-02-13': '설날',
    '2029-02-14': '설날 연휴',
    '2029-03-01': '삼일절',
    '2029-05-05': '어린이날',
    '2029-05-07': '대체휴일',
    '2029-05-20': '부처님오신날',
    '2029-05-21': '대체휴일',
    '2029-06-06': '현충일',
    '2029-07-01': '창립기념일',
    '2029-08-15': '광복절',
    '2029-09-21': '추석 연휴',
    '2029-09-22': '추석',
    '2029-09-23': '추석 연휴',
    '2029-09-24': '대체휴일',
    '2029-10-03': '개천절',
    '2029-10-09': '한글날',
    '2029-12-25': '성탄절',
  },
  2030: {
    '2030-01-01': '신정',
    '2030-02-02': '설날 연휴',
    '2030-02-03': '설날',
    '2030-02-04': '설날 연휴',
    '2030-02-05': '대체휴일',
    '2030-03-01': '삼일절',
    '2030-05-05': '어린이날',
    '2030-05-06': '대체휴일',
    '2030-05-09': '부처님오신날',
    '2030-06-06': '현충일',
    '2030-07-01': '창립기념일',
    '2030-08-15': '광복절',
    '2030-09-11': '추석 연휴',
    '2030-09-12': '추석',
    '2030-09-13': '추석 연휴',
    '2030-10-03': '개천절',
    '2030-10-09': '한글날',
    '2030-12-25': '성탄절',
  },
};

export function normalizeKoreanHolidayName(rawName: string): string {
  const s = rawName.trim();
  if (!s) return '';
  if (s === '1월 1일' || s === '새해' || s === '새해 첫날') return '신정';
  if (s === '3ㆍ1절' || s === '3·1절' || s === '3.1절') return '삼일절';
  if (s === '기독탄신일' || s === '크리스마스') return '성탄절';
  if (s.includes('부처님') || s.includes('석가탄신일')) return '부처님오신날';
  if (s.includes('대체공휴일') || s.includes('대체휴일')) return '대체휴일';
  if (s.includes('임시공휴일')) return '임시공휴일';
  return s;
}

export function getBuiltinKoreanHolidays(year: number): Record<string, string> {
  return { ...(BUILTIN_KOREAN_HOLIDAYS[year] ?? {}) };
}

export interface HolidaySyncResult {
  holidays: Record<string, string>;
  source: 'holidays-kr' | 'nager-date' | 'builtin';
  fetchedCount: number;
}

/**
 * 무료 오픈 한국 공휴일 API(API 키 불필요)에서 최신 공휴일(대체·임시공휴일 포함)을 가져옵니다.
 * 네트워크 차단/오프라인 시 내장 2026~2030 한국 공휴일 데이터를 반환합니다.
 */
export async function fetchKoreanHolidays(year: number): Promise<HolidaySyncResult> {
  const builtin = getBuiltinKoreanHolidays(year);

  // 1차: 대한민국 관공서 공휴일 오픈 JSON (holidays.hyunbin.page)
  try {
    const res = await fetch(`https://holidays.hyunbin.page/${year}.json`, {
      method: 'GET',
      cache: 'no-cache',
    });
    if (res.ok) {
      const json = (await res.json()) as Record<string, string[] | string>;
      const fetched: Record<string, string> = {};
      for (const [dateStr, val] of Object.entries(json)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
        const names = Array.isArray(val) ? val : [val];
        const clean = Array.from(
          new Set(names.map((n) => normalizeKoreanHolidayName(String(n))).filter(Boolean)),
        ).join('·');
        if (clean) fetched[dateStr] = clean;
      }
      if (Object.keys(fetched).length > 0) {
        return {
          holidays: { ...builtin, ...fetched },
          source: 'holidays-kr',
          fetchedCount: Object.keys(fetched).length,
        };
      }
    }
  } catch {
    // fallback to Nager.Date
  }

  // 2차: Nager.Date 무료 글로벌 공휴일 API (KR)
  try {
    const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/KR`, {
      method: 'GET',
      cache: 'no-cache',
    });
    if (res.ok) {
      const list = (await res.json()) as Array<{ date?: string; localName?: string }>;
      const fetched: Record<string, string> = {};
      if (Array.isArray(list)) {
        for (const item of list) {
          if (!item.date || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) continue;
          const clean = normalizeKoreanHolidayName(item.localName ?? '');
          if (clean) fetched[item.date] = clean;
        }
      }
      if (Object.keys(fetched).length > 0) {
        return {
          holidays: { ...builtin, ...fetched },
          source: 'nager-date',
          fetchedCount: Object.keys(fetched).length,
        };
      }
    }
  } catch {
    // fallback to builtin
  }

  return {
    holidays: builtin,
    source: 'builtin',
    fetchedCount: Object.keys(builtin).length,
  };
}
