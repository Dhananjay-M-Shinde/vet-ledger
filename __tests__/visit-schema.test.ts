import { describe, expect, test } from '@jest/globals';
import {
  computeRemainingPaise,
  createVisitFormSchema,
  tryParseRupeesToPaise,
  visitFormSchema,
  type VisitFormValues,
} from '../lib/visitSchema';
import { zodResolver } from '../lib/zodResolver';

function makeValidValues(overrides: Partial<VisitFormValues> = {}): VisitFormValues {
  return {
    visitDate: '2026-12-12',
    ownerName: 'Ramesh Patil',
    mobile: '+91 98765 43210',
    village: 'Baramati',
    animalType: 'Cow',
    animalCount: '1',
    disease: 'Mastitis',
    treatment: 'Antibiotic',
    totalFee: '1500',
    received: '500',
    ...overrides,
  };
}

describe('lib/visitSchema', () => {
  test('computeRemainingPaise computes exact integer paise difference', () => {
    expect(computeRemainingPaise('1500', '500')).toBe(100000);
    expect(computeRemainingPaise('1500', '')).toBe(150000);
    expect(computeRemainingPaise('100.50', '100.50')).toBe(0);
    expect(computeRemainingPaise('', '100')).toBeNull();
    expect(computeRemainingPaise('abc', '0')).toBeNull();
    expect(computeRemainingPaise('500', '700')).toBe(-20000);
  });

  test('tryParseRupeesToPaise handles blank and negative inputs', () => {
    expect(tryParseRupeesToPaise('', 0)).toBe(0);
    expect(tryParseRupeesToPaise('', null)).toBeNull();
    expect(tryParseRupeesToPaise('-10', null)).toBeNull();
    expect(tryParseRupeesToPaise('125.5', null)).toBe(12550);
  });

  test('visitFormSchema accepts valid form values and optional received', () => {
    expect(visitFormSchema.safeParse(makeValidValues()).success).toBe(true);
    expect(visitFormSchema.safeParse(makeValidValues({ received: '' })).success).toBe(true);
  });

  test('visitFormSchema enforces required fields, 10-digit mobile, and received <= totalFee', () => {
    const missing = visitFormSchema.safeParse(
      makeValidValues({ ownerName: ' ', mobile: '123', disease: '', totalFee: '' })
    );
    expect(missing.success).toBe(false);
    if (!missing.success) {
      const paths = missing.error.issues.map((i) => i.path[0]);
      expect(paths).toContain('ownerName');
      expect(paths).toContain('mobile');
      expect(paths).toContain('disease');
      expect(paths).toContain('totalFee');
    }

    const overpaid = visitFormSchema.safeParse(
      makeValidValues({ totalFee: '500', received: '500.01' })
    );
    expect(overpaid.success).toBe(false);
    if (!overpaid.success) {
      expect(overpaid.error.issues[0]?.path).toEqual(['received']);
    }

    const badCount = visitFormSchema.safeParse(makeValidValues({ animalCount: '0' }));
    expect(badCount.success).toBe(false);
  });

  test('zodResolver formats field errors for react-hook-form', async () => {
    const resolver = zodResolver(visitFormSchema);
    const valid = await resolver(makeValidValues(), undefined, {
      fields: {},
      shouldUseNativeValidation: false,
    });
    expect(valid.errors).toEqual({});

    const invalid = await resolver(makeValidValues({ totalFee: '500', received: '600' }), undefined, {
      fields: {},
      shouldUseNativeValidation: false,
    });
    expect(invalid.errors.received?.message).toBe('Received amount cannot exceed total fee');
  });

  test('createVisitFormSchema enforces minimum totalFee equal to already paid in edit mode', () => {
    const editSchema = createVisitFormSchema(50000); // Rs 500 already received
    expect(editSchema.safeParse(makeValidValues({ totalFee: '500', received: '0' })).success).toBe(
      true
    );
    const tooLow = editSchema.safeParse(makeValidValues({ totalFee: '450', received: '0' }));
    expect(tooLow.success).toBe(false);
    if (!tooLow.success) {
      expect(tooLow.error.issues[0]?.path).toEqual(['totalFee']);
    }
  });
});
