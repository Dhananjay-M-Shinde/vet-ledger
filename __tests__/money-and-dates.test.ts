import { describe, expect, test } from '@jest/globals';
import { isValidDateString, offsetISTDateString, toISTDateString, todayIST } from '../lib/dates';
import { formatINR, paiseToRupees, rupeesToPaise } from '../lib/money';

describe('lib/money', () => {
  test('rupeesToPaise converts integers and decimals without float drift', () => {
    expect(rupeesToPaise(0)).toBe(0);
    expect(rupeesToPaise(1)).toBe(100);
    expect(rupeesToPaise(125.5)).toBe(12550);
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(rupeesToPaise('0.1')).toBe(10);
    expect(rupeesToPaise('1,25,000')).toBe(12500000);
    expect(rupeesToPaise('1,25,000.50')).toBe(12500050);
    expect(rupeesToPaise('1.005')).toBe(101);
    expect(rupeesToPaise('-0')).toBe(0);
    expect(rupeesToPaise('-250.75')).toBe(-25075);
  });

  test('rupeesToPaise handles large amounts cleanly', () => {
    expect(rupeesToPaise('10,00,00,000')).toBe(10000000000);
    expect(formatINR(rupeesToPaise('10,00,00,000'))).toBe('Rs 10,00,00,000');
  });

  test('rupeesToPaise rejects invalid inputs', () => {
    expect(() => rupeesToPaise('')).toThrow();
    expect(() => rupeesToPaise('abc')).toThrow();
    expect(() => rupeesToPaise(Number.NaN)).toThrow();
    expect(() => rupeesToPaise(Number.POSITIVE_INFINITY)).toThrow();
  });

  test('paiseToRupees requires safe integer paise', () => {
    expect(paiseToRupees(0)).toBe(0);
    expect(paiseToRupees(12550)).toBe(125.5);
    expect(() => paiseToRupees(12.5)).toThrow();
  });

  test('formatINR formats with Indian digit grouping', () => {
    expect(formatINR(0)).toBe('Rs 0');
    expect(formatINR(50000)).toBe('Rs 500');
    expect(formatINR(12500000)).toBe('Rs 1,25,000');
    expect(formatINR(12500050)).toBe('Rs 1,25,000.50');
    expect(formatINR(123456789)).toBe('Rs 12,34,567.89');
    expect(formatINR(12500000, { showPaise: true })).toBe('Rs 1,25,000.00');
    expect(formatINR(-12500000)).toBe('-Rs 1,25,000');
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

  test('isValidDateString validates real calendar dates', () => {
    expect(isValidDateString('2026-12-12')).toBe(true);
    expect(isValidDateString('2024-02-29')).toBe(true);
    expect(isValidDateString('2026-02-29')).toBe(false);
    expect(isValidDateString('2026-13-01')).toBe(false);
    expect(isValidDateString('12-12-2026')).toBe(false);
  });
});
