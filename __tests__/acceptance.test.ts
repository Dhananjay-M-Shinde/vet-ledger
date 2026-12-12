import { afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { SupabaseClient } from '@supabase/supabase-js';
import { drizzle } from 'drizzle-orm/sql-js';
import initSqlJs, { type Database as SqlJsNativeDatabase } from 'sql.js';
import migrations from '../db/migrations/migrations';
import {
  addPayment,
  createVisit,
  getOwnerLedger,
  getPendingSyncCount,
  getReport,
  getVisitWithTotals,
  listPendingByOwner,
  listRecentVisits,
  searchVisits,
  softDeletePayment,
  softDeleteVisit,
  updateVisit,
  type AppDatabase,
} from '../db/queries';
import * as schema from '../db/schema';
import { owners, payments, visits } from '../db/schema';
import { formatINR, parseRupees } from '../lib/money';
import { pullRestore, pushBackup } from '../lib/sync';

jest.mock('expo-crypto', () => ({
  randomUUID: () => globalThis.crypto.randomUUID(),
}));

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemAsync: jest.fn(async () => null),
    setItemAsync: jest.fn(async () => undefined),
  },
}));

type CloudStore = {
  owners: Map<string, Record<string, any>>;
  visits: Map<string, Record<string, any>>;
  payments: Map<string, Record<string, any>>;
};

function createTestDatabase(sqlModule: Awaited<ReturnType<typeof initSqlJs>>) {
  const native = new sqlModule.Database();
  native.run('PRAGMA foreign_keys = ON;');
  for (const entry of migrations.journal.entries) {
    const key = `m${entry.idx.toString().padStart(4, '0')}` as keyof typeof migrations.migrations;
    const sqlText = migrations.migrations[key];
    for (const statement of sqlText.split('--> statement-breakpoint')) {
      const trimmed = statement.trim();
      if (trimmed) {
        native.run(trimmed);
      }
    }
  }
  return {
    native,
    db: drizzle(native, { schema }) as AppDatabase,
  };
}

function createFakeCloud(options?: { failAfterUpserts?: { table: keyof CloudStore; callNumber: number } }) {
  const store: CloudStore = {
    owners: new Map(),
    visits: new Map(),
    payments: new Map(),
  };
  let offline = false;
  let failRule = options?.failAfterUpserts ?? null;
  const upsertCalls: Record<keyof CloudStore, number> = {
    owners: 0,
    visits: 0,
    payments: 0,
  };

  const client = {
    auth: {
      getSession: async () => ({
        data: {
          session: { user: { id: 'vet-satyajeet', email: 'satyajeet@vetledger.app' } },
        },
        error: null,
      }),
    },
    from: (tableName: keyof CloudStore) => ({
      select: (_cols: string) => {
        const makeOrderedQuery = () => ({
          order: () => makeOrderedQuery(),
          range: async (fromIdx: number, toIdx: number) => {
            if (offline) {
              return { data: null, error: { message: 'Network unavailable' } };
            }
            const allRows = Array.from(store[tableName].values())
              .sort((a, b) => Number(a.updated_at) - Number(b.updated_at))
              .map((row) => ({ ...row, vet_id: 'vet-satyajeet' }));
            return { data: allRows.slice(fromIdx, toIdx + 1), error: null };
          },
        });
        return {
          ...makeOrderedQuery(),
          in: async (_col: string, ids: string[]) => {
            if (offline) {
              return { data: null, error: { message: 'Network unavailable' } };
            }
            const rows = ids
              .map((id) => store[tableName].get(id))
              .filter(Boolean)
              .map((r) => ({ id: r!.id, updated_at: r!.updated_at }));
            return { data: rows, error: null };
          },
        };
      },
      upsert: async (rows: Array<Record<string, any>>) => {
        if (offline) {
          return { error: { message: 'Network unavailable' } };
        }
        upsertCalls[tableName] += 1;
        if (
          failRule &&
          failRule.table === tableName &&
          upsertCalls[tableName] === failRule.callNumber
        ) {
          return { error: { message: `Interrupted upload on ${tableName} batch ${failRule.callNumber}` } };
        }
        for (const row of rows) {
          store[tableName].set(row.id, { ...row });
        }
        return { error: null };
      },
    }),
  } as unknown as SupabaseClient;

  return {
    client,
    store,
    setOffline: (next: boolean) => {
      offline = next;
    },
    clearFailRule: () => {
      failRule = null;
    },
  };
}

let sqlModule: Awaited<ReturnType<typeof initSqlJs>>;
let nativeDb: SqlJsNativeDatabase;
let db: AppDatabase;

beforeAll(async () => {
  sqlModule = await initSqlJs();
});

beforeEach(() => {
  const created = createTestDatabase(sqlModule);
  nativeDb = created.native;
  db = created.db;
});

afterEach(() => {
  nativeDb.close();
});

describe('SPEC section 9 acceptance tests & hardening', () => {
  test('AT1-AT7: full offline workflow, reconnect sync, restore, payments, owner reuse, edit fee, soft delete', async () => {
    const cloud = createFakeCloud();
    cloud.setOffline(true);

    // AT1: In airplane mode, add 3 visits with partial payments
    const v1 = createVisit(
      {
        ownerName: 'Ramesh Patil',
        mobile: '9876543210',
        village: 'Baramati',
        visitDate: '2026-12-10',
        disease: 'Mastitis',
        totalFee: parseRupees(1000),
        received: parseRupees(400),
      },
      db
    );
    // AT5: Entering an existing mobile reuses the owner and does not create a duplicate
    const v2 = createVisit(
      {
        ownerName: 'Ramesh Patil',
        mobile: '+91 98765 43210',
        village: 'Baramati',
        visitDate: '2026-12-11',
        disease: 'Checkup',
        totalFee: parseRupees(500),
        received: parseRupees(200),
      },
      db
    );
    const v3 = createVisit(
      {
        ownerName: 'Suresh Kale',
        mobile: '9822001122',
        village: 'Phaltan',
        visitDate: '2026-12-12',
        disease: 'Fever',
        totalFee: parseRupees(800),
        received: parseRupees(300),
      },
      db
    );

    expect(v2.ownerId).toBe(v1.ownerId);
    expect(db.select().from(owners).all()).toHaveLength(2);
    expect(listRecentVisits(10, db)).toHaveLength(3);

    const offlineReport = getReport('2026-12-10', '2026-12-12', db);
    expect(offlineReport).toEqual({
      from: '2026-12-10',
      to: '2026-12-12',
      billed: parseRupees(2300),
      collected: parseRupees(900),
      pending: parseRupees(1400),
      visitCount: 3,
    });

    // Offline push fails safely and keeps waiting count
    const pendingBeforeReconnect = getPendingSyncCount(db);
    expect(pendingBeforeReconnect).toBe(8); // 2 owners + 3 visits + 3 payments
    const offlinePush = await pushBackup({
      supabase: cloud.client,
      database: db,
      persistLastBackup: false,
    });
    expect(offlinePush.status).toBe('error');
    expect(getPendingSyncCount(db)).toBe(8);

    // AT2: Reconnect -> status moves from waiting to All data backed up (0 remaining)
    cloud.setOffline(false);
    const onlinePush = await pushBackup({
      supabase: cloud.client,
      database: db,
      persistLastBackup: false,
    });
    expect(onlinePush.status).toBe('synced');
    expect(onlinePush.remainingCount).toBe(0);
    expect(getPendingSyncCount(db)).toBe(0);

    // AT4: Payment equal to remaining makes pending 0; larger payment rejected
    expect(() =>
      addPayment({ visitId: v3.visitId, amount: parseRupees(501), paymentDate: '2026-12-12' }, db)
    ).toThrow('Payment amount exceeds pending balance');
    const exactPay = addPayment(
      { visitId: v3.visitId, amount: parseRupees(500), paymentDate: '2026-12-12' },
      db
    );
    expect(exactPay.pendingAfter).toBe(0);
    expect(getVisitWithTotals(v3.visitId, db)?.pending).toBe(0);

    // AT6: Editing a visit's fee recalculates pending everywhere
    updateVisit(
      {
        visitId: v1.visitId,
        ownerName: 'Ramesh Patil',
        mobile: '9876543210',
        village: 'Baramati',
        visitDate: '2026-12-10',
        animalCount: 1,
        disease: 'Mastitis',
        totalFee: parseRupees(1500), // increased from 1000 -> 1500
      },
      db
    );
    expect(getVisitWithTotals(v1.visitId, db)?.pending).toBe(parseRupees(1100));
    expect(getOwnerLedger(v1.ownerId, db)?.totalPending).toBe(parseRupees(1400)); // 1100 + 300

    // AT7: Deleting a visit removes it from pending and reports, and deletion syncs
    expect(softDeleteVisit(v2.visitId, db)).toBe(true);
    expect(getOwnerLedger(v1.ownerId, db)?.totalPending).toBe(parseRupees(1100));
    expect(searchVisits('Checkup', db)).toHaveLength(0);

    const syncAfterChanges = await pushBackup({
      supabase: cloud.client,
      database: db,
      persistLastBackup: false,
    });
    expect(syncAfterChanges.status).toBe('synced');
    expect(syncAfterChanges.remainingCount).toBe(0);
    expect(cloud.store.visits.get(v2.visitId)?.deleted).toBe(1);

    // AT3: Uninstall, reinstall, sign in -> all data restored with identical pending totals
    const reinstalled = createTestDatabase(sqlModule);
    try {
      const restoreRes = await pullRestore({
        supabase: cloud.client,
        database: reinstalled.db,
        persistLastBackup: false,
      });
      expect(restoreRes.status).toBe('restored');
      expect(listPendingByOwner(reinstalled.db)).toEqual(listPendingByOwner(db));
      expect(getReport('2026-12-01', '2026-12-31', reinstalled.db)).toEqual(
        getReport('2026-12-01', '2026-12-31', db)
      );
    } finally {
      reinstalled.native.close();
    }
  });

  test('AT8: totals use integer rupees throughout with zero rounding drift', () => {
    const visit = createVisit(
      {
        ownerName: 'Whole Rupee Check',
        mobile: '9800011122',
        visitDate: '2026-12-12',
        disease: 'Vaccination',
        totalFee: parseRupees(4000),
        received: parseRupees(500),
      },
      db
    );
    expect(getVisitWithTotals(visit.visitId, db)?.total).toBe(4000);
    expect(getVisitWithTotals(visit.visitId, db)?.pending).toBe(3500);
    expect(formatINR(3500)).toBe('Rs 3,500');

    // Reject fractional float amounts
    expect(() =>
      addPayment({ visitId: visit.visitId, amount: 10.5, paymentDate: '2026-12-12' }, db)
    ).toThrow();

    // Add 100 small payments of Rs 15 each = Rs 1,500
    for (let i = 0; i < 100; i += 1) {
      addPayment({ visitId: visit.visitId, amount: parseRupees('15'), paymentDate: '2026-12-12' }, db);
    }
    const details = getVisitWithTotals(visit.visitId, db)!;
    expect(Number.isSafeInteger(details.total)).toBe(true);
    expect(Number.isSafeInteger(details.paid)).toBe(true);
    expect(Number.isSafeInteger(details.pending)).toBe(true);
    expect(details.paid).toBe(2000);
    expect(details.pending).toBe(2000);
    expect(formatINR(details.pending)).toBe('Rs 2,000');
  });

  test('Hardening: syncs 600 rows (500+ rows) in batches and restores cleanly', async () => {
    for (let i = 0; i < 200; i += 1) {
      const mobile = String(9000000000 + i);
      createVisit(
        {
          ownerName: `Farmer ${i}`,
          mobile,
          village: `Village ${i % 10}`,
          visitDate: '2026-12-12',
          disease: 'Routine Care',
          totalFee: parseRupees(500 + (i % 5) * 100),
          received: parseRupees(200),
        },
        db
      );
    }

    // 200 owners + 200 visits + 200 payments = 600 rows
    expect(getPendingSyncCount(db)).toBe(600);

    const cloud = createFakeCloud();
    const pushRes = await pushBackup({
      supabase: cloud.client,
      database: db,
      batchSize: 150,
      persistLastBackup: false,
    });

    expect(pushRes.status).toBe('synced');
    expect(pushRes.uploadedCount).toBe(600);
    expect(pushRes.remainingCount).toBe(0);
    expect(cloud.store.owners.size).toBe(200);
    expect(cloud.store.visits.size).toBe(200);
    expect(cloud.store.payments.size).toBe(200);

    const fresh = createTestDatabase(sqlModule);
    try {
      const restoreRes = await pullRestore({
        supabase: cloud.client,
        database: fresh.db,
        pageSize: 120,
        persistLastBackup: false,
      });
      expect(restoreRes.status).toBe('restored');
      expect(restoreRes.counts).toEqual({ owners: 200, visits: 200, payments: 200 });
      expect(getReport('2026-12-01', '2026-12-31', fresh.db)).toEqual(
        getReport('2026-12-01', '2026-12-31', db)
      );
      expect(listPendingByOwner(fresh.db)).toEqual(listPendingByOwner(db));
    } finally {
      fresh.native.close();
    }
  });

  test('Hardening: long offline period with creates, edits, payments, and soft deletes syncs accurately', async () => {
    const cloud = createFakeCloud();
    cloud.setOffline(true);

    // Day 1 offline
    const v1 = createVisit(
      {
        ownerName: 'Long Offline Farmer',
        mobile: '9870011223',
        village: 'Shirur',
        visitDate: '2026-11-15',
        disease: 'Fever',
        totalFee: parseRupees(1000),
        received: parseRupees(300),
      },
      db
    );
    // Day 10 offline: partial payment + fee edit
    const p2 = addPayment({ visitId: v1.visitId, amount: parseRupees(200), paymentDate: '2026-11-25' }, db);
    updateVisit(
      {
        visitId: v1.visitId,
        ownerName: 'Long Offline Farmer',
        mobile: '9870011223',
        village: 'Shirur',
        visitDate: '2026-11-15',
        animalCount: 1,
        disease: 'Mastitis',
        totalFee: parseRupees(1200),
      },
      db
    );
    // Day 20 offline: soft-delete second payment, add replacement payment, add another visit and delete it
    softDeletePayment(p2.paymentId, db);
    addPayment({ visitId: v1.visitId, amount: parseRupees(400), paymentDate: '2026-12-05' }, db);
    const vTemp = createVisit(
      {
        ownerName: 'Long Offline Farmer',
        mobile: '9870011223',
        visitDate: '2026-12-06',
        disease: 'Mistake Entry',
        totalFee: parseRupees(500),
      },
      db
    );
    softDeleteVisit(vTemp.visitId, db);

    // Repeated failed sync attempts during offline month
    for (let i = 0; i < 3; i += 1) {
      const attempt = await pushBackup({
        supabase: cloud.client,
        database: db,
        persistLastBackup: false,
      });
      expect(attempt.status).toBe('error');
    }
    expect(getPendingSyncCount(db)).toBe(6); // 1 owner + 2 visits + 3 payments

    // Reconnect after 30 days
    cloud.setOffline(false);
    const synced = await pushBackup({
      supabase: cloud.client,
      database: db,
      persistLastBackup: false,
    });
    expect(synced.status).toBe('synced');
    expect(synced.uploadedCount).toBe(6);
    expect(synced.remainingCount).toBe(0);

    const fresh = createTestDatabase(sqlModule);
    try {
      await pullRestore({
        supabase: cloud.client,
        database: fresh.db,
        persistLastBackup: false,
      });
      expect(getReport('2026-11-01', '2026-12-31', fresh.db)).toEqual(
        getReport('2026-11-01', '2026-12-31', db)
      );
      expect(getVisitWithTotals(v1.visitId, fresh.db)?.pending).toBe(parseRupees(500));
      expect(getVisitWithTotals(vTemp.visitId, fresh.db)).toBeNull();
    } finally {
      fresh.native.close();
    }
  });

  test('Hardening: interrupted mid-upload resumes from remaining unsynced batches without duplication', async () => {
    for (let i = 0; i < 150; i += 1) {
      createVisit(
        {
          ownerName: `Batch Owner ${i}`,
          mobile: String(9100000000 + i),
          visitDate: '2026-12-12',
          disease: 'Checkup',
          totalFee: parseRupees(400),
          received: parseRupees(100),
        },
        db
      );
    }

    // 150 owners + 150 visits + 150 payments = 450 rows
    expect(getPendingSyncCount(db)).toBe(450);

    // Interrupt on the 2nd batch of visits (batchSize = 100)
    const cloud = createFakeCloud({ failAfterUpserts: { table: 'visits', callNumber: 2 } });
    const interrupted = await pushBackup({
      supabase: cloud.client,
      database: db,
      batchSize: 100,
      persistLastBackup: false,
    });

    expect(interrupted.status).toBe('error');
    // 150 owners + 100 visits succeeded (250 synced); 50 visits + 150 payments remain (200)
    expect(interrupted.remainingCount).toBe(200);
    expect(cloud.store.owners.size).toBe(150);
    expect(cloud.store.visits.size).toBe(100);
    expect(cloud.store.payments.size).toBe(0);

    // Resume upload -> only the remaining 200 rows are uploaded
    cloud.clearFailRule();
    const resumed = await pushBackup({
      supabase: cloud.client,
      database: db,
      batchSize: 100,
      persistLastBackup: false,
    });

    expect(resumed.status).toBe('synced');
    expect(resumed.uploadedCount).toBe(200);
    expect(resumed.remainingCount).toBe(0);
    expect(cloud.store.owners.size).toBe(150);
    expect(cloud.store.visits.size).toBe(150);
    expect(cloud.store.payments.size).toBe(150);
  });
});
