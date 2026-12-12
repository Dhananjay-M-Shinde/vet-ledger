import { z } from 'zod';
import { normalizeMobile } from '../db/queries';
import { isValidDateString } from './dates';
import { formatINR, rupeesToPaise } from './money';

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
 * Parses a rupee form string to non-negative integer paise, returning null if invalid.
 * Blank string returns defaultPaise (default: null).
 */
export function tryParseRupeesToPaise(
  raw: string,
  defaultPaise: number | null = null
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return defaultPaise;
  }
  try {
    const paise = rupeesToPaise(trimmed);
    return paise >= 0 ? paise : null;
  } catch {
    return null;
  }
}

/**
 * Computes live remaining paise from raw form strings.
 * Returns null if totalFee is missing/invalid or received is invalid.
 */
export function computeRemainingPaise(totalFeeRaw: string, receivedRaw: string): number | null {
  const totalPaise = tryParseRupeesToPaise(totalFeeRaw, null);
  const receivedPaise = tryParseRupeesToPaise(receivedRaw, 0);
  if (totalPaise === null || receivedPaise === null) {
    return null;
  }
  return totalPaise - receivedPaise;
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
      .refine((val) => tryParseRupeesToPaise(val, null) !== null, {
        message: 'Enter a valid fee amount',
      }),
    received: z
      .string()
      .trim()
      .refine((val) => tryParseRupeesToPaise(val, 0) !== null, {
        message: 'Enter a valid received amount',
      }),
  })
  .superRefine((data, ctx) => {
    const totalPaise = tryParseRupeesToPaise(data.totalFee, null);
    const receivedPaise = tryParseRupeesToPaise(data.received, 0);
    if (totalPaise !== null && receivedPaise !== null && receivedPaise > totalPaise) {
      ctx.addIssue({
        code: 'custom',
        path: ['received'],
        message: 'Received amount cannot exceed total fee',
      });
    }
  });

export function createVisitFormSchema(minTotalFeePaise = 0) {
  return visitFormSchema.superRefine((data, ctx) => {
    if (minTotalFeePaise <= 0) {
      return;
    }
    const totalPaise = tryParseRupeesToPaise(data.totalFee, null);
    if (totalPaise !== null && totalPaise < minTotalFeePaise) {
      ctx.addIssue({
        code: 'custom',
        path: ['totalFee'],
        message: `Total fee cannot be less than already received (${formatINR(minTotalFeePaise)})`,
      });
    }
  });
}
