/**
 * Integer-rupee money helpers.
 * All monetary values in storage and calculations are whole integer rupees (no paise/floats).
 */

function assertSafeIntegerRupees(rupees: number): void {
  if (!Number.isSafeInteger(rupees)) {
    throw new Error(`Expected integer rupees, received: ${rupees}`);
  }
}

/**
 * Parses a rupee input (integer number or string, e.g. 4000, "1,25,000") to integer rupees.
 * Rejects fractional/decimal amounts and non-finite inputs.
 */
export function parseRupees(input: number | string): number {
  if (typeof input === 'number') {
    if (!Number.isSafeInteger(input)) {
      throw new Error(`Invalid whole rupee amount: ${input}`);
    }
    return input === 0 ? 0 : input;
  }

  const cleaned = input.trim().replace(/,/g, '');
  if (cleaned.length === 0) {
    throw new Error('Rupee amount cannot be empty');
  }

  if (!/^-?\d+$/.test(cleaned)) {
    throw new Error(`Invalid whole rupee amount: "${input}"`);
  }

  const parsed = Number(cleaned);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`Rupee amount exceeds safe integer range: "${input}"`);
  }

  return parsed === 0 ? 0 : parsed;
}

function groupIndianDigits(intStr: string): string {
  if (intStr.length <= 3) {
    return intStr;
  }
  const lastThree = intStr.slice(-3);
  const rest = intStr.slice(0, -3);
  const pairs: string[] = [];
  for (let i = rest.length; i > 0; i -= 2) {
    const start = Math.max(0, i - 2);
    pairs.unshift(rest.slice(start, i));
  }
  return `${pairs.join(',')},${lastThree}`;
}

/**
 * Formats whole integer rupees using Indian digit grouping (e.g. 4000 -> "Rs 4,000").
 */
export function formatINR(rupees: number): string {
  assertSafeIntegerRupees(rupees);

  const isNegative = rupees < 0;
  const abs = Math.abs(rupees);
  const grouped = groupIndianDigits(abs.toString());
  const prefix = isNegative ? '-Rs ' : 'Rs ';
  return `${prefix}${grouped}`;
}
