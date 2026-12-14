const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30 (IST has no DST)

/**
 * Formats a Date or epoch ms timestamp as YYYY-MM-DD in India Standard Time (IST).
 */
export function toISTDateString(dateOrMs: Date | number = Date.now()): string {
  const ms = typeof dateOrMs === 'number' ? dateOrMs : dateOrMs.getTime();
  if (!Number.isFinite(ms)) {
    throw new Error(`Invalid date value: ${dateOrMs}`);
  }
  const istDate = new Date(ms + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = (istDate.getUTCMonth() + 1).toString().padStart(2, '0');
  const day = istDate.getUTCDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns today's date in IST as YYYY-MM-DD.
 */
export function todayIST(): string {
  return toISTDateString(Date.now());
}

/**
 * Returns an IST YYYY-MM-DD date string shifted by `daysOffset` days from `baseMs`.
 */
export function offsetISTDateString(daysOffset: number, baseMs: number = Date.now()): string {
  const dayMs = 24 * 60 * 60 * 1000;
  return toISTDateString(baseMs + daysOffset * dayMs);
}

/**
 * Returns the Monday (YYYY-MM-DD in IST) of the week containing `baseMs`.
 */
export function startOfWeekIST(baseMs: number = Date.now()): string {
  const istDate = new Date(baseMs + IST_OFFSET_MS);
  const utcDay = istDate.getUTCDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const daysSinceMonday = utcDay === 0 ? 6 : utcDay - 1;
  return offsetISTDateString(-daysSinceMonday, baseMs);
}

/**
 * Returns the first day of the month (YYYY-MM-01 in IST) containing `baseMs`.
 */
export function startOfMonthIST(baseMs: number = Date.now()): string {
  const istDate = new Date(baseMs + IST_OFFSET_MS);
  const year = istDate.getUTCFullYear();
  const month = (istDate.getUTCMonth() + 1).toString().padStart(2, '0');
  return `${year}-${month}-01`;
}

export type ReportPreset = 'today' | 'week' | 'month';

/**
 * Computes inclusive [from, to] IST date range for Today, This week (Mon..today), or This month.
 */
export function getReportPresetRange(
  preset: ReportPreset,
  baseMs: number = Date.now()
): { from: string; to: string } {
  const to = toISTDateString(baseMs);
  switch (preset) {
    case 'today':
      return { from: to, to };
    case 'week':
      return { from: startOfWeekIST(baseMs), to };
    case 'month':
      return { from: startOfMonthIST(baseMs), to };
  }
}

/**
 * Returns current time as epoch milliseconds.
 */
export function nowEpochMs(): number {
  return Date.now();
}

/**
 * Formats an epoch ms timestamp as "YYYY-MM-DD HH:MM IST" in India Standard Time.
 */
export function formatISTDateTime(ms: number): string {
  if (!Number.isFinite(ms)) {
    throw new Error(`Invalid epoch ms: ${ms}`);
  }
  const istDate = new Date(ms + IST_OFFSET_MS);
  const datePart = toISTDateString(ms);
  const hours = istDate.getUTCHours().toString().padStart(2, '0');
  const minutes = istDate.getUTCMinutes().toString().padStart(2, '0');
  return `${datePart} ${hours}:${minutes} IST`;
}

/**
 * Validates a YYYY-MM-DD calendar date string.
 */
export function isValidDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

const MARATHI_WEEKDAYS = [
  'रविवार',
  'सोमवार',
  'मंगळवार',
  'बुधवार',
  'गुरुवार',
  'शुक्रवार',
  'शनिवार',
] as const;

/**
 * Returns the Marathi weekday name (e.g. "सोमवार") for a valid YYYY-MM-DD date string.
 */
export function getMarathiWeekday(dateStr: string): string {
  if (!isValidDateString(dateStr)) {
    return '';
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return MARATHI_WEEKDAYS[utcDay] ?? '';
}

/**
 * Formats YYYY-MM-DD alongside its Marathi weekday (e.g. "2026-12-14 • सोमवार").
 */
export function formatDateWithMarathiDay(dateStr: string): string {
  const weekday = getMarathiWeekday(dateStr);
  return weekday ? `${dateStr} • ${weekday}` : dateStr;
}

/**
 * Shifts a YYYY-MM-DD date string by `daysDelta` days safely in UTC without DST drift.
 */
export function shiftDateString(dateStr: string, daysDelta: number): string {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid date string: "${dateStr}"`);
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const shiftedMs = Date.UTC(year, month - 1, day + daysDelta);
  const shifted = new Date(shiftedMs);
  const y = shifted.getUTCFullYear();
  const m = (shifted.getUTCMonth() + 1).toString().padStart(2, '0');
  const d = shifted.getUTCDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface CalendarCell {
  dateStr: string | null;
  dayNumber: number | null;
}

/**
 * Builds a 7-column (Sun..Sat) calendar grid for the given 0-based month.
 */
export function buildCalendarMonthCells(year: number, monthIndex: number): CalendarCell[] {
  const firstDayOfWeek = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const monthStr = (monthIndex + 1).toString().padStart(2, '0');

  const cells: CalendarCell[] = [];
  for (let i = 0; i < firstDayOfWeek; i += 1) {
    cells.push({ dateStr: null, dayNumber: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dayStr = day.toString().padStart(2, '0');
    cells.push({
      dateStr: `${year}-${monthStr}-${dayStr}`,
      dayNumber: day,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateStr: null, dayNumber: null });
  }
  return cells;
}
