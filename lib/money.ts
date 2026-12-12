/**
 * Integer-paise money helpers.
 * All monetary values in storage and calculations are integer paise (Rs 1 = 100 paise).
 */

function assertSafeIntegerPaise(paise: number): void {
  if (!Number.isSafeInteger(paise)) {
    throw new Error(`Expected integer paise, received: ${paise}`);
  }
}

/**
 * Converts a rupee input (number or string, e.g. 125.5, "1,25,000.50") to integer paise.
 * Avoids floating-point drift on decimal inputs such as 0.1 + 0.2.
 */
export function rupeesToPaise(input: number | string): number {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      throw new Error(`Invalid rupee amount: ${input}`);
    }
    const sign = input < 0 ? -1 : 1;
    const abs = Math.abs(input);
    // Round at 6 decimal places first to eliminate binary float dust (e.g. 0.1 + 0.2 = 0.30000000000000004),
    // then convert via exact string parsing.
    const normalized = abs.toFixed(6);
    const result = sign * rupeesToPaise(normalized);
    return result === 0 ? 0 : result;
  }

  const cleaned = input.trim().replace(/,/g, '');
  if (cleaned.length === 0) {
    throw new Error('Rupee amount cannot be empty');
  }

  const match = /^(-)?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/.exec(cleaned);
  if (!match) {
    throw new Error(`Invalid rupee amount: "${input}"`);
  }

  const isNegative = match[1] === '-';
  const wholePart = match[2] ?? '0';
  const fracPart = match[3] ?? match[4] ?? '';

  const wholeRupees = Number(wholePart);
  if (!Number.isSafeInteger(wholeRupees)) {
    throw new Error(`Rupee amount too large: "${input}"`);
  }

  const paddedFrac = fracPart.padEnd(3, '0');
  const twoDigits = Number(paddedFrac.slice(0, 2));
  const thirdDigit = Number(paddedFrac.charAt(2));
  const roundedPaise = wholeRupees * 100 + twoDigits + (thirdDigit >= 5 ? 1 : 0);

  if (!Number.isSafeInteger(roundedPaise)) {
    throw new Error(`Paise amount exceeds safe integer range: "${input}"`);
  }

  const result = isNegative ? -roundedPaise : roundedPaise;
  return result === 0 ? 0 : result;
}

/**
 * Converts integer paise to rupees for display/form inputs.
 */
export function paiseToRupees(paise: number): number {
  assertSafeIntegerPaise(paise);
  return paise / 100;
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

export interface FormatINROptions {
  showPaise?: boolean;
}

/**
 * Formats integer paise using Indian digit grouping (e.g. "Rs 1,25,000").
 * Uses pure integer math so formatting never introduces float rounding errors.
 */
export function formatINR(paise: number, options?: FormatINROptions): string {
  assertSafeIntegerPaise(paise);

  const isNegative = paise < 0;
  const abs = Math.abs(paise);
  const remPaise = abs % 100;
  const wholeRupees = (abs - remPaise) / 100;

  const grouped = groupIndianDigits(wholeRupees.toString());
  const prefix = isNegative ? '-Rs ' : 'Rs ';

  if (remPaise === 0 && !options?.showPaise) {
    return `${prefix}${grouped}`;
  }

  return `${prefix}${grouped}.${remPaise.toString().padStart(2, '0')}`;
}
