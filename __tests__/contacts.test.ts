import { describe, expect, test } from '@jest/globals';
import {
  extractValidContactEntries,
  filterContactEntries,
  type DeviceContactEntry,
} from '../lib/contacts';

describe('lib/contacts', () => {
  test('extractValidContactEntries normalizes Indian mobile numbers, deduplicates, and sorts by name', () => {
    const entries = extractValidContactEntries([
      {
        id: 'c1',
        name: 'Suresh Gaikwad',
        phoneNumbers: [
          { number: '+91 98220 11223', label: 'mobile' },
          { number: '020-254321', label: 'landline' }, // not 10 digits -> skipped
          { number: '09822011223', label: 'work' }, // duplicate normalized mobile -> skipped
        ],
      },
      {
        id: 'c2',
        firstName: 'Anil',
        lastName: 'Pawar',
        phoneNumbers: [
          { number: '91-98500-44556', label: 'mobile' },
          { number: '9850044557', label: 'other' },
        ],
      },
      {
        id: 'c3',
        name: null,
        phoneNumbers: [{ number: '9822011223', label: 'mobile' }], // unnamed duplicate -> skipped
      },
      {
        id: 'c4',
        name: 'No Number',
        phoneNumbers: [],
      },
    ]);

    expect(entries).toEqual([
      {
        key: 'c2-9850044556-0',
        name: 'Anil Pawar',
        mobile: '9850044556',
        label: 'mobile',
      },
      {
        key: 'c2-9850044557-1',
        name: 'Anil Pawar',
        mobile: '9850044557',
        label: 'other',
      },
      {
        key: 'c1-9822011223-0',
        name: 'Suresh Gaikwad',
        mobile: '9822011223',
        label: 'mobile',
      },
    ]);
  });

  test('filterContactEntries filters by name or mobile digits including +91 prefixes', () => {
    const sample: DeviceContactEntry[] = [
      { key: '1', name: 'Anil Pawar', mobile: '9850044556', label: 'mobile' },
      { key: '2', name: 'Ramesh Patil', mobile: '9876543210', label: 'mobile' },
      { key: '3', name: 'Suresh Gaikwad', mobile: '9822011223', label: 'work' },
    ];

    expect(filterContactEntries(sample, '')).toHaveLength(3);
    expect(filterContactEntries(sample, 'ramesh').map((e) => e.mobile)).toEqual(['9876543210']);
    expect(filterContactEntries(sample, '98220').map((e) => e.name)).toEqual(['Suresh Gaikwad']);
    expect(filterContactEntries(sample, '+91 98500').map((e) => e.name)).toEqual(['Anil Pawar']);
  });

  test('supports Expo 58 Contact.getAllDetails fullName/givenName/phones payload shape', () => {
    const entries = extractValidContactEntries([
      {
        fullName: 'Vikram Shinde',
        phones: [{ id: 'p1', label: 'mobile', number: '+91 97654 32109' }],
      },
      {
        fullName: null,
        givenName: 'Kiran',
        familyName: 'Jadhav',
        phones: [{ id: 'p2', label: 'home', number: '09765432108' }],
      },
    ]);

    expect(entries).toEqual([
      {
        key: 'row-1-9765432108-0',
        name: 'Kiran Jadhav',
        mobile: '9765432108',
        label: 'home',
      },
      {
        key: 'row-0-9765432109-0',
        name: 'Vikram Shinde',
        mobile: '9765432109',
        label: 'mobile',
      },
    ]);
  });
});
