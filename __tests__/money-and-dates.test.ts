import { describe, expect, test } from '@jest/globals';
import {
  buildCalendarMonthCells,
  formatDateWithMarathiDay,
  formatISTDateTime,
  getMarathiWeekday,
  getReportPresetRange,
  isValidDateString,
  offsetISTDateString,
  shiftDateString,
  startOfMonthIST,
  startOfWeekIST,
  toISTDateString,
  todayIST,
} from '../lib/dates';
import { formatINR, parseRupees } from '../lib/money';

describe('lib/money', () => {
  test('parseRupees parses whole integer rupees and strips commas', () => {
    expect(parseRupees(0)).toBe(0);
    expect(parseRupees(1)).toBe(1);
    expect(parseRupees(4000)).toBe(4000);
    expect(parseRupees('4000')).toBe(4000);
    expect(parseRupees('1,25,000')).toBe(125000);
    expect(parseRupees('-0')).toBe(0);
    expect(parseRupees('-250')).toBe(-250);
  });

  test('parseRupees handles large amounts cleanly', () => {
    expect(parseRupees('10,00,00,000')).toBe(100000000);
    expect(formatINR(parseRupees('10,00,00,000'))).toBe('Rs 10,00,00,000');
  });

  test('parseRupees rejects decimals, floats, and invalid inputs', () => {
    expect(() => parseRupees('')).toThrow();
    expect(() => parseRupees('abc')).toThrow();
    expect(() => parseRupees(125.5)).toThrow();
    expect(() => parseRupees('125.50')).toThrow();
    expect(() => parseRupees(Number.NaN)).toThrow();
    expect(() => parseRupees(Number.POSITIVE_INFINITY)).toThrow();
  });

  test('formatINR formats whole rupees with Indian digit grouping', () => {
    expect(formatINR(0)).toBe('Rs 0');
    expect(formatINR(500)).toBe('Rs 500');
    expect(formatINR(4000)).toBe('Rs 4,000');
    expect(formatINR(125000)).toBe('Rs 1,25,000');
    expect(formatINR(1234567)).toBe('Rs 12,34,567');
    expect(formatINR(-125000)).toBe('-Rs 1,25,000');
    expect(() => formatINR(10.5)).toThrow();
  });
});

describe('lib/dates', () => {
  test('toISTDateString converts UTC timestamps to IST (UTC+05:30)', () => {
    // 18:29:59 UTC = 23:59:59 IST on the same day
    expect(toISTDateString(Date.UTC(2026, 11, 12, 18, 29, 59))).toBe('2026-12-12');
    // 18:30:00 UTC = 00:00:00 IST on the next day
    expect(toISTDateString(Date.UTC(2026, 11, 12, 18, 30, 0))).toBe('2026-12-13');
  });

  test('todayIST returns YYYY-MM-DD format', () => {
    expect(todayIST()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('offsetISTDateString shifts IST date by whole days', () => {
    const base = Date.UTC(2026, 11, 12, 10, 0, 0); // 15:30 IST on 2026-12-12
    expect(offsetISTDateString(0, base)).toBe('2026-12-12');
    expect(offsetISTDateString(-1, base)).toBe('2026-12-11');
  });

  test('startOfWeekIST, startOfMonthIST, and getReportPresetRange compute IST bounds', () => {
    // Saturday 2026-12-12 15:30 IST -> Monday is 2026-12-07
    const saturday = Date.UTC(2026, 11, 12, 10, 0, 0);
    expect(startOfWeekIST(saturday)).toBe('2026-12-07');
    expect(startOfMonthIST(saturday)).toBe('2026-12-01');
    expect(getReportPresetRange('today', saturday)).toEqual({
      from: '2026-12-12',
      to: '2026-12-12',
    });
    expect(getReportPresetRange('week', saturday)).toEqual({
      from: '2026-12-07',
      to: '2026-12-12',
    });
    expect(getReportPresetRange('month', saturday)).toEqual({
      from: '2026-12-01',
      to: '2026-12-12',
    });

    // Sunday 2026-12-13 15:30 IST -> Monday of same week is still 2026-12-07
    const sunday = Date.UTC(2026, 11, 13, 10, 0, 0);
    expect(startOfWeekIST(sunday)).toBe('2026-12-07');

    // Monday 2026-12-07 00:15 IST (18:45 UTC on Dec 6) -> Monday is 2026-12-07
    const mondayEarly = Date.UTC(2026, 11, 6, 18, 45, 0);
    expect(startOfWeekIST(mondayEarly)).toBe('2026-12-07');
  });

  test('isValidDateString validates real calendar dates', () => {
    expect(isValidDateString('2026-12-12')).toBe(true);
    expect(isValidDateString('2024-02-29')).toBe(true);
    expect(isValidDateString('2026-02-29')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('12-12-2026')).toBe(false);
  });

  test('formatISTDateTime formats epoch ms in IST', () => {
    // 2026-12-12 18:45 UTC -> 2026-12-13 00:15 IST
    expect(formatISTDateTime(Date.UTC(2026, 11, 12, 18, 45, 0))).toBe('2026-12-13 00:15 IST');
  });

  test('shiftDateString steps dates across month and year boundaries', () => {
    expect(shiftDateString('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDateString('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftDateString('2026-12-31', 1)).toBe('2027-01-01');
    expect(() => shiftDateString('bad-date', 1)).toThrow();
  });

  test('buildCalendarMonthCells builds padded 7-column month grids', () => {
    // December 2026: Dec 1 is Tuesday (index 2), 31 days -> 2 leading + 31 days + 2 trailing = 35 cells
    const dec2026 = buildCalendarMonthCells(2026, 11);
    expect(dec2026).toHaveLength(35);
    expect(dec2026[0]).toEqual({ dateStr: null, dayNumber: null });
    expect(dec2026[1]).toEqual({ dateStr: null, dayNumber: null });
    expect(dec2026[2]).toEqual({ dateStr: '2026-12-01', dayNumber: 1 });
    expect(dec2026[32]).toEqual({ dateStr: '2026-12-31', dayNumber: 31 });
  });

  test('getMarathiWeekday and formatDateWithMarathiDay return Marathi day names', () => {
    // 2026-12-13 is Sunday, 2026-12-14 is Monday
    expect(getMarathiWeekday('2026-12-13')).toBe('रविवार');
    expect(getMarathiWeekday('2026-12-14')).toBe('सोमवार');
    expect(getMarathiWeekday('invalid')).toBe('');
    expect(formatDateWithMarathiDay('2026-12-14')).toBe('2026-12-14 • सोमवार');
  });
});
