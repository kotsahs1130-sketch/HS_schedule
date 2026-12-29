export function formatDateISO(year: number, month: number, day: number): string {
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function parseDateISO(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function getDayOfWeek(dateStr: string): number {
  return parseDateISO(dateStr).getDay(); // 0=Sun, 1=Mon ... 6=Sat
}

export function isWeekendDate(dateStr: string): boolean {
  const dow = getDayOfWeek(dateStr);
  return dow === 0 || dow === 6;
}

export function addDays(dateStr: string, days: number): string {
  const d = parseDateISO(dateStr);
  d.setDate(d.getDate() + days);
  return formatDateISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function expandDateRange(startDate: string, endDate: string, skipWeekends = false): string[] {
  const result: string[] = [];
  if (!startDate || !endDate || startDate > endDate) return result;
  let cur = startDate;
  let guard = 0;
  while (cur <= endDate && guard < 400) {
    if (!skipWeekends || !isWeekendDate(cur)) {
      result.push(cur);
    }
    cur = addDays(cur, 1);
    guard++;
  }
  return result;
}

export function getWeekdayName(dow: number): string {
  return ['일', '월', '화', '수', '목', '금', '토'][dow] ?? '';
}

export function formatShortDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number);
  const dow = getWeekdayName(getDayOfWeek(dateStr));
  return `${m}/${d}(${dow})`;
}

export function formatMonthDay(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${m}월 ${d}일`;
}

export interface WeekBlock {
  weekIndex: number;
  monday: string;
  weekdays: string[]; // Mon..Fri (5 dates)
  saturday: string;
  sunday: string;
  allDates: string[]; // Mon..Sun
}

/**
 * Returns Mon..Sun week rows covering a given year & month (1-12).
 * Matches the 26년 월별 배정표 layout where each row starts on Monday.
 */
export function getMonthWeeks(year: number, month: number): WeekBlock[] {
  const firstDay = new Date(year, month - 1, 1);
  const lastDay = new Date(year, month, 0);

  // Find Monday of the week containing firstDay (if firstDay is Sun, go back 6 days)
  const firstDow = firstDay.getDay(); // 0=Sun, 1=Mon..6=Sat
  const offsetToMon = firstDow === 0 ? -6 : 1 - firstDow;
  const cursor = new Date(year, month - 1, 1 + offsetToMon);

  const weeks: WeekBlock[] = [];
  let weekIdx = 0;

  // If the first week's Mon-Fri has NO days in the target month (e.g. month starts on Sat/Sun), skip it unless weekend has classes
  while (cursor <= lastDay) {
    const monStr = formatDateISO(cursor.getFullYear(), cursor.getMonth() + 1, cursor.getDate());
    const weekdays = [0, 1, 2, 3, 4].map((i) => addDays(monStr, i));
    const saturday = addDays(monStr, 5);
    const sunday = addDays(monStr, 6);
    const allDates = [...weekdays, saturday, sunday];

    const hasTargetMonthDay = allDates.some((dt) => Number(dt.slice(5, 7)) === month);
    if (hasTargetMonthDay) {
      weeks.push({
        weekIndex: weekIdx++,
        monday: monStr,
        weekdays,
        saturday,
        sunday,
        allDates,
      });
    }
    cursor.setDate(cursor.getDate() + 7);
  }

  return weeks;
}

export function isDateInRange(dateStr: string, startDate: string, endDate: string): boolean {
  return dateStr >= startDate && dateStr <= endDate;
}

export function getMonthIndex(dateStr: string): number {
  return Number(dateStr.slice(5, 7)) - 1; // 0..11
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
