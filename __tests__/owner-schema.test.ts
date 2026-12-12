import { describe, expect, test } from '@jest/globals';
import {
  formatIndianMobile,
  getOwnerInitials,
  resolveAnimalAvatarKind,
} from '../lib/ownerDisplay';
import { ownerFormSchema, tryParseLivestockCount } from '../lib/ownerSchema';

describe('ownerFormSchema', () => {
  test('tryParseLivestockCount handles blank, valid whole integers, and rejects invalid input', () => {
    expect(tryParseLivestockCount('')).toBe(0);
    expect(tryParseLivestockCount('0')).toBe(0);
    expect(tryParseLivestockCount('25')).toBe(25);
    expect(tryParseLivestockCount('-1')).toBeNull();
    expect(tryParseLivestockCount('2.5')).toBeNull();
    expect(tryParseLivestockCount('abc')).toBeNull();
  });

  test('validates a complete owner profile', () => {
    const result = ownerFormSchema.safeParse({
      name: 'Ramesh Patil',
      mobile: '+91 98765 43210',
      village: 'Baramati',
      livestockCount: '8',
    });
    expect(result.success).toBe(true);
  });

  test('rejects missing name, invalid mobile, and negative or decimal livestock count', () => {
    const result = ownerFormSchema.safeParse({
      name: '   ',
      mobile: '1234',
      village: '',
      livestockCount: '3.5',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((issue) => issue.path[0]);
      expect(fields).toContain('name');
      expect(fields).toContain('mobile');
      expect(fields).toContain('livestockCount');
    }
  });

  test('ownerDisplay helpers format initials and 10-digit Indian mobile numbers', () => {
    expect(getOwnerInitials('Ramesh Patil')).toBe('RP');
    expect(getOwnerInitials('Satyajeet')).toBe('SA');
    expect(getOwnerInitials('   ')).toBe('?');
    expect(formatIndianMobile('9876543210')).toBe('98765 43210');
  });

  test('resolveAnimalAvatarKind maps English and Marathi livestock names accurately', () => {
    expect(resolveAnimalAvatarKind('Cow')).toBe('cow');
    expect(resolveAnimalAvatarKind('Buffalo')).toBe('buffalo');
    expect(resolveAnimalAvatarKind('Mhais')).toBe('buffalo');
    expect(resolveAnimalAvatarKind('Goat')).toBe('goat');
    expect(resolveAnimalAvatarKind('Sheli')).toBe('goat');
    expect(resolveAnimalAvatarKind(null)).toBe('cow');
  });
});
