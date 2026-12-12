import { describe, expect, test } from '@jest/globals';
import {
  computeRemainingRupees,
  createVisitFormSchema,
  tryParseRupees,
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
    totalFee: '4000',
    received: '500',
    ...overrides,
  };
}

describe('lib/visitSchema', () => {
  test('computeRemainingRupees computes exact integer rupee difference', () => {
    expect(computeRemainingRupees('4000', '500')).toBe(3500);
    expect(computeRemainingRupees('4000', '')).toBe(4000);
    expect(computeRemainingRupees('1000', '1000')).toBe(0);
    expect(computeRemainingRupees('', '100')).toBeNull();
    expect(computeRemainingRupees('abc', '0')).toBeNull();
    expect(computeRemainingRupees('100.50', '0')).toBeNull();
    expect(computeRemainingRupees('500', '700')).toBe(-200);
  });

  test('tryParseRupees handles blank, decimal, and negative inputs', () => {
    expect(tryParseRupees('', 0)).toBe(0);
    expect(tryParseRupees('', null)).toBeNull();
    expect(tryParseRupees('-10', null)).toBeNull();
    expect(tryParseRupees('125.5', null)).toBeNull();
    expect(tryParseRupees('4000', null)).toBe(4000);
  });

  test('visitFormSchema accepts valid form values and optional received', () => {
    expect(visitFormSchema.safeParse(makeValidValues()).success).toBe(true);
    expect(visitFormSchema.safeParse(makeValidValues({ received: '' })).success).toBe(true);
  });

  test('visitFormSchema enforces required fields, whole rupees, 10-digit mobile, and received <= totalFee', () => {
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

    const decimalFee = visitFormSchema.safeParse(makeValidValues({ totalFee: '400.50' }));
    expect(decimalFee.success).toBe(false);

    const overpaid = visitFormSchema.safeParse(
      makeValidValues({ totalFee: '500', received: '501' })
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
    const editSchema = createVisitFormSchema(500); // Rs 500 already received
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
