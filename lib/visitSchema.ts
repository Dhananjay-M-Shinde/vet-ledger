import { z } from 'zod';
import { normalizeMobile } from '../db/queries';
import { isValidDateString } from './dates';
import { formatINR, parseRupees } from './money';

export interface VisitFormValues {
  visitDate: string;
  ownerName: string;
  mobile: string;
  village: string;
  animalType: string;
  animalCount: string;
  disease: string;
  treatment: string;
  totalFee: string;
  received: string;
}

/**
 * Parses a rupee form string to non-negative integer rupees, returning null if invalid.
 * Blank string returns defaultRupees (default: null).
 */
export function tryParseRupees(
  raw: string,
  defaultRupees: number | null = null
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return defaultRupees;
  }
  try {
    const rupees = parseRupees(trimmed);
    return rupees >= 0 ? rupees : null;
  } catch {
    return null;
  }
}

/**
 * Computes live remaining rupees from raw form strings.
 * Returns null if totalFee is missing/invalid or received is invalid.
 */
export function computeRemainingRupees(totalFeeRaw: string, receivedRaw: string): number | null {
  const totalRupees = tryParseRupees(totalFeeRaw, null);
  const receivedRupees = tryParseRupees(receivedRaw, 0);
  if (totalRupees === null || receivedRupees === null) {
    return null;
  }
  return totalRupees - receivedRupees;
}

export const visitFormSchema = z
  .object({
    visitDate: z
      .string()
      .trim()
      .refine((val) => isValidDateString(val), {
        message: 'Enter a valid date (YYYY-MM-DD)',
      }),
    ownerName: z.string().trim().min(1, 'Owner name is required'),
    mobile: z
      .string()
      .trim()
      .min(1, 'Mobile number is required')
      .refine(
        (val) => {
          try {
            normalizeMobile(val);
            return true;
          } catch {
            return false;
          }
        },
        { message: 'Enter a valid 10-digit mobile number' }
      ),
    village: z.string(),
    animalType: z.string(),
    animalCount: z
      .string()
      .trim()
      .refine(
        (val) => {
          if (!/^\d+$/.test(val)) {
            return false;
          }
          const num = Number(val);
          return Number.isSafeInteger(num) && num >= 1;
        },
        { message: 'Animal count must be at least 1' }
      ),
    disease: z.string().trim().min(1, 'Disease is required'),
    treatment: z.string(),
    totalFee: z
      .string()
      .trim()
      .min(1, 'Total fee is required')
      .refine((val) => tryParseRupees(val, null) !== null, {
        message: 'Enter a whole rupee amount (no decimals)',
      }),
    received: z
      .string()
      .trim()
      .refine((val) => tryParseRupees(val, 0) !== null, {
        message: 'Enter a whole rupee amount (no decimals)',
      }),
  })
  .superRefine((data, ctx) => {
    const totalRupees = tryParseRupees(data.totalFee, null);
    const receivedRupees = tryParseRupees(data.received, 0);
    if (totalRupees !== null && receivedRupees !== null && receivedRupees > totalRupees) {
      ctx.addIssue({
        code: 'custom',
        path: ['received'],
        message: 'Received amount cannot exceed total fee',
      });
    }
  });

export function createVisitFormSchema(minTotalFeeRupees = 0) {
  return visitFormSchema.superRefine((data, ctx) => {
    if (minTotalFeeRupees <= 0) {
      return;
    }
    const totalRupees = tryParseRupees(data.totalFee, null);
    if (totalRupees !== null && totalRupees < minTotalFeeRupees) {
      ctx.addIssue({
        code: 'custom',
        path: ['totalFee'],
        message: `Total fee cannot be less than already received (${formatINR(minTotalFeeRupees)})`,
      });
    }
  });
}
