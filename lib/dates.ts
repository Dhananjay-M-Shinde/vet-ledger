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
 * Returns current time as epoch milliseconds.
 */
export function nowEpochMs(): number {
  return Date.now();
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
