import { describe, expect, test } from '@jest/globals';
import { buildDueReminderMessage } from '../lib/reminders';

describe('lib/reminders', () => {
  test('formats pending due reminder message with unpaid visits in whole rupees', () => {
    const message = buildDueReminderMessage({
      ownerName: 'Ramesh Patil',
      totalPending: 1500,
      unpaidVisits: [
        { visitDate: '2026-12-10', disease: 'Mastitis', pending: 1000 },
        { visitDate: '2026-12-12', disease: 'Fever', pending: 500 },
        { visitDate: '2026-12-01', disease: 'Old Paid', pending: 0 },
      ],
    });

    expect(message).toContain('Namaste Ramesh Patil,');
    expect(message).toContain('Pending veterinary visit dues: Rs 1,500');
    expect(message).toContain('2026-12-10 (Mastitis): Rs 1,000');
    expect(message).toContain('2026-12-12 (Fever): Rs 500');
    expect(message).not.toContain('Old Paid');
  });

  test('summarizes extra unpaid visits cleanly when more than 6 exist', () => {
    const unpaidVisits = Array.from({ length: 8 }, (_, idx) => ({
      visitDate: `2026-12-0${idx + 1}`,
      disease: 'Checkup',
      pending: 250,
    }));

    const message = buildDueReminderMessage({
      ownerName: 'Sagar',
      totalPending: 2000,
      unpaidVisits,
    });

    expect(message).toContain('...and 2 more visit(s)');
  });
});
