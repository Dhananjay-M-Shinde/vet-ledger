import { z } from 'zod';
import { normalizeMobile } from '../db/queries';

export interface OwnerFormValues {
  name: string;
  mobile: string;
  village: string;
  livestockCount: string;
}

/**
 * Parses a non-negative integer count string (blank defaults to 0), or returns null if invalid.
 */
export function tryParseLivestockCount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return 0;
  }
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

export const ownerFormSchema = z.object({
  name: z.string().trim().min(1, 'Owner name is required'),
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
  livestockCount: z
    .string()
    .trim()
    .refine((val) => tryParseLivestockCount(val) !== null, {
      message: 'Total livestock must be 0 or a whole number',
    }),
});
