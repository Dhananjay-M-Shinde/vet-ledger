import { describe, expect, jest, test } from '@jest/globals';
import { getDisplayUsername, resolveLoginEmail } from '../lib/supabase';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
    getItemAsync: jest.fn(),
    setItemAsync: jest.fn(),
  },
}));

describe('lib/supabase auth helpers', () => {
  test('resolveLoginEmail maps provisioned usernames to @vetledger.app', () => {
    expect(resolveLoginEmail('satyajeet')).toBe('satyajeet@vetledger.app');
    expect(resolveLoginEmail('  Dhananjay  ')).toBe('dhananjay@vetledger.app');
    expect(resolveLoginEmail('SAGAR')).toBe('sagar@vetledger.app');
  });

  test('resolveLoginEmail accepts full emails and rejects invalid inputs', () => {
    expect(resolveLoginEmail('Vet.One@Example.com')).toBe('vet.one@example.com');
    expect(() => resolveLoginEmail('')).toThrow();
    expect(() => resolveLoginEmail('   ')).toThrow();
    expect(() => resolveLoginEmail('bad@email')).toThrow();
    expect(() => resolveLoginEmail('invalid name!')).toThrow();
  });

  test('getDisplayUsername formats email prefix nicely', () => {
    expect(getDisplayUsername('satyajeet@vetledger.app')).toBe('Satyajeet');
    expect(getDisplayUsername('dhananjay@vetledger.app')).toBe('Dhananjay');
    expect(getDisplayUsername(null)).toBe('Signed-in Vet');
  });
});
