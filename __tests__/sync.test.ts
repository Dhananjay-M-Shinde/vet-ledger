import { afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { SupabaseClient } from '@supabase/supabase-js';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sql-js';
import initSqlJs, { type Database as SqlJsNativeDatabase } from 'sql.js';
import migrations from '../db/migrations/migrations';
import {
  addPayment,
  createOwner,
  createVisit,
  getPendingSyncCount,
  getReport,
  listPendingByOwner,
  markRowsSynced,
  restoreBackupData,
  softDeletePayment,
  softDeleteVisit,
  updateOwner,
  type AppDatabase,
} from '../db/queries';
import * as schema from '../db/schema';
import { owners, payments, visits } from '../db/schema';
import { parseRupees } from '../lib/money';
import { computeBackoffMs, pullRestore, pushBackup, type RestoreStage } from '../lib/sync';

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

function createFakeSupabase(options?: {
  signedIn?: boolean;
  failTable?: 'owners' | 'visits' | 'payments';
}) {
  const store: CloudStore = {
    owners: new Map(),
    visits: new Map(),
    payments: new Map(),
  };
  const upsertLog: Array<{ table: string; ids: string[] }> = [];
  const signedIn = options?.signedIn ?? true;

  const client = {
    auth: {
      getSession: async () => ({
        data: {
          session: signedIn ? { user: { id: 'vet-1', email: 'satyajeet@vetledger.app' } } : null,
        },
        error: null,
      }),
    },
    from: (tableName: keyof CloudStore) => ({
      select: (_cols: string) => {
        const makeOrderedQuery = () => ({
          order: () => makeOrderedQuery(),
          range: async (fromIdx: number, toIdx: number) => {
            const allRows = Array.from(store[tableName].values())
              .sort((a, b) => Number(a.updated_at) - Number(b.updated_at))
              .map((row) => ({ ...row, vet_id: 'vet-1' }));
            return { data: allRows.slice(fromIdx, toIdx + 1), error: null };
          },
        });
        return {
          ...makeOrderedQuery(),
          in: async (_col: string, ids: string[]) => {
            const rows = ids
              .map((id) => store[tableName].get(id))
              .filter(Boolean)
              .map((r) => ({ id: r!.id, updated_at: r!.updated_at }));
            return { data: rows, error: null };
          },
        };
      },
      upsert: async (rows: Array<Record<string, any>>) => {
        if (options?.failTable === tableName) {
          return { error: { message: `Simulated ${tableName} network failure` } };
        }
        upsertLog.push({ table: tableName, ids: rows.map((r) => r.id) });
        for (const row of rows) {
          store[tableName].set(row.id, { ...row });
        }
        return { error: null };
      },
    }),
  } as unknown as SupabaseClient;

  return { client, store, upsertLog };
}

let sqlModule: Awaited<ReturnType<typeof initSqlJs>>;
let sqlite: SqlJsNativeDatabase;
let db: AppDatabase;

beforeAll(async () => {
  sqlModule = await initSqlJs();
});

beforeEach(() => {
  sqlite = new sqlModule.Database();
  sqlite.run('PRAGMA foreign_keys = ON;');
  for (const entry of migrations.journal.entries) {
    const key = `m${entry.idx.toString().padStart(4, '0')}` as keyof typeof migrations.migrations;
    const sqlText = migrations.migrations[key];
    for (const statement of sqlText.split('--> statement-breakpoint')) {
      const trimmed = statement.trim();
      if (trimmed) {
        sqlite.run(trimmed);
      }
    }
  }
  db = drizzle(sqlite, { schema });
});

afterEach(() => {
  sqlite.close();
});

describe('lib/sync pushBackup', () => {
  test('uploads owners -> visits -> payments in order and sets synced_at', async () => {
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
    addPayment({ visitId: v1.visitId, amount: parseRupees(200), paymentDate: '2026-12-11' }, db);

    // 1 owner + 1 visit + 2 payments = 4 rows pending
    expect(getPendingSyncCount(db)).toBe(4);

    const { client, store, upsertLog } = createFakeSupabase();
    let clock = Date.now() + 10_000;
    const result = await pushBackup({
      supabase: client,
      database: db,
      now: () => ++clock,
      persistLastBackup: false,
    });

    expect(result.status).toBe('synced');
    expect(result.uploadedCount).toBe(4);
    expect(result.remainingCount).toBe(0);
    expect(getPendingSyncCount(db)).toBe(0);
    expect(upsertLog.map((entry) => entry.table)).toEqual(['owners', 'visits', 'payments']);
    expect(store.owners.size).toBe(1);
    expect(store.visits.size).toBe(1);
    expect(store.payments.size).toBe(2);

    // Subsequent push with no changes is a noop
    const noopResult = await pushBackup({
      supabase: client,
      database: db,
      now: () => ++clock,
      persistLastBackup: false,
    });
    expect(noopResult.status).toBe('noop');
    expect(noopResult.uploadedCount).toBe(0);

    // Soft-deleting the visit marks visit + 2 payments as updated_at > synced_at (3 rows)
    softDeleteVisit(v1.visitId, db);
    expect(getPendingSyncCount(db)).toBe(3);

    clock = Date.now() + 20_000;
    const deletePush = await pushBackup({
      supabase: client,
      database: db,
      now: () => ++clock,
      persistLastBackup: false,
    });
    expect(deletePush.status).toBe('synced');
    expect(deletePush.uploadedCount).toBe(3);
    expect(store.visits.get(v1.visitId)?.deleted).toBe(1);
  });

  test('does not overwrite cloud row when cloud updated_at is newer or equal', async () => {
    const v1 = createVisit(
      {
        ownerName: 'Suresh Kale',
        mobile: '9822001122',
        visitDate: '2026-12-10',
        disease: 'Fever',
        totalFee: parseRupees(800),
      },
      db
    );

    const { client, store, upsertLog } = createFakeSupabase();
    const localVisit = db.select().from(visits).where(eq(visits.id, v1.visitId)).get()!;
    // Pre-populate cloud with a newer updated_at for the visit
    store.visits.set(v1.visitId, {
      ...localVisit,
      disease: 'Cloud Newer Diagnosis',
      updated_at: localVisit.updated_at + 5000,
    });

    let clock = Date.now() + 10_000;
    const result = await pushBackup({
      supabase: client,
      database: db,
      now: () => ++clock,
      persistLastBackup: false,
    });

    expect(result.status).toBe('synced');
    // Only the owner should have been upserted; visit was skipped because cloud was newer
    expect(upsertLog.map((e) => e.table)).toEqual(['owners']);
    expect(store.visits.get(v1.visitId)?.disease).toBe('Cloud Newer Diagnosis');
    expect(getPendingSyncCount(db)).toBe(0);
  });

  test('retains unsynced state on network error and supports batching', async () => {
    const v1 = createVisit(
      {
        ownerName: 'Owner 1',
        mobile: '9000000001',
        visitDate: '2026-12-10',
        disease: 'D1',
        totalFee: parseRupees(500),
        received: parseRupees(100),
      },
      db
    );
    createVisit(
      {
        ownerName: 'Owner 2',
        mobile: '9000000002',
        visitDate: '2026-12-10',
        disease: 'D2',
        totalFee: parseRupees(600),
      },
      db
    );
    createVisit(
      {
        ownerName: 'Owner 3',
        mobile: '9000000003',
        visitDate: '2026-12-10',
        disease: 'D3',
        totalFee: parseRupees(700),
      },
      db
    );

    // 3 owners + 3 visits + 1 payment = 7 pending rows
    expect(getPendingSyncCount(db)).toBe(7);

    // Fail on visits -> owners succeed, visits & payments stay pending
    const failing = createFakeSupabase({ failTable: 'visits' });
    let clock = Date.now() + 10_000;
    const errResult = await pushBackup({
      supabase: failing.client,
      database: db,
      now: () => ++clock,
      batchSize: 2,
      persistLastBackup: false,
    });

    expect(errResult.status).toBe('error');
    expect(errResult.remainingCount).toBe(4); // 3 visits + 1 payment left

    // Now succeed with batchSize = 2
    const recovery = createFakeSupabase();
    const okResult = await pushBackup({
      supabase: recovery.client,
      database: db,
      now: () => ++clock,
      batchSize: 2,
      persistLastBackup: false,
    });

    expect(okResult.status).toBe('synced');
    expect(okResult.remainingCount).toBe(0);

    // Verify markRowsSynced respects cutoffMs (does not mark rows edited after cutoffMs)
    const ownerRow = db.select().from(owners).where(eq(owners.id, v1.ownerId)).get()!;
    const latestTs = Math.max(ownerRow.updated_at, ownerRow.synced_at ?? 0);
    db.update(owners)
      .set({ updated_at: latestTs + 500 })
      .where(eq(owners.id, v1.ownerId))
      .run();
    markRowsSynced('owners', [v1.ownerId], latestTs + 100, latestTs, db);
    expect(getPendingSyncCount(db)).toBe(1);
    expect(db.select().from(payments).all()).toHaveLength(1);
  });

  test('computeBackoffMs increases exponentially and caps at 60s', () => {
    expect(computeBackoffMs(1)).toBe(2000);
    expect(computeBackoffMs(2)).toBe(4000);
    expect(computeBackoffMs(3)).toBe(8000);
    expect(computeBackoffMs(10)).toBe(60000);
  });

  test('skips push when signed out', async () => {
    createVisit(
      {
        ownerName: 'Offline Vet',
        mobile: '9111122222',
        visitDate: '2026-12-10',
        disease: 'Checkup',
        totalFee: parseRupees(300),
      },
      db
    );

    const { client } = createFakeSupabase({ signedIn: false });
    const res = await pushBackup({
      supabase: client,
      database: db,
      persistLastBackup: false,
    });
    expect(res.status).toBe('skipped');
    expect(res.remainingCount).toBe(2);
  });

  test('pullRestore restores all rows (including soft-deleted) to an empty DB and matches totals', async () => {
    const v1 = createVisit(
      {
        ownerName: 'Ramesh Patil',
        mobile: '9876543210',
        village: 'Baramati',
        visitDate: '2026-12-08',
        disease: 'Mastitis',
        totalFee: parseRupees(1500),
        received: parseRupees(500),
      },
      db
    );
    const extraPay = addPayment(
      { visitId: v1.visitId, amount: parseRupees(250), paymentDate: '2026-12-09' },
      db
    );
    createVisit(
      {
        ownerName: 'Suresh Kale',
        mobile: '9822001122',
        village: 'Phaltan',
        visitDate: '2026-12-10',
        disease: 'Fever',
        totalFee: parseRupees(900),
      },
      db
    );
    const vDeleted = createVisit(
      {
        ownerName: 'Deleted Case',
        mobile: '9833001122',
        visitDate: '2026-12-11',
        disease: 'Checkup',
        totalFee: parseRupees(400),
        received: parseRupees(100),
      },
      db
    );
    softDeletePayment(extraPay.paymentId, db);
    softDeleteVisit(vDeleted.visitId, db);

    const originalReport = getReport('2026-12-01', '2026-12-12', db);
    const originalPending = listPendingByOwner(db);

    const { client, store } = createFakeSupabase();
    const pushRes = await pushBackup({
      supabase: client,
      database: db,
      persistLastBackup: false,
    });
    expect(pushRes.status).toBe('synced');
    expect(store.owners.size).toBe(3);
    expect(store.visits.size).toBe(3);
    expect(store.payments.size).toBe(3);

    // Simulate fresh install with empty SQLite database
    const freshSqlite = new sqlModule.Database();
    freshSqlite.run('PRAGMA foreign_keys = ON;');
    for (const entry of migrations.journal.entries) {
      const key = `m${entry.idx.toString().padStart(4, '0')}` as keyof typeof migrations.migrations;
      const sqlText = migrations.migrations[key];
      for (const statement of sqlText.split('--> statement-breakpoint')) {
        const trimmed = statement.trim();
        if (trimmed) {
          freshSqlite.run(trimmed);
        }
      }
    }
    const freshDb = drizzle(freshSqlite, { schema });

    try {
      const stages: RestoreStage[] = [];
      const restoreRes = await pullRestore({
        supabase: client,
        database: freshDb,
        pageSize: 2,
        persistLastBackup: false,
        onProgress: (p) => stages.push(p.stage),
      });

      expect(restoreRes.status).toBe('restored');
      expect(restoreRes.counts).toEqual({ owners: 3, visits: 3, payments: 3 });
      expect(stages).toEqual(['checking', 'owners', 'visits', 'payments', 'saving', 'done']);
      expect(getPendingSyncCount(freshDb)).toBe(0);

      // Soft-deleted rows are preserved locally
      expect(freshDb.select().from(visits).all()).toHaveLength(3);
      expect(freshDb.select().from(payments).all()).toHaveLength(3);

      // Totals match original device 100%
      expect(getReport('2026-12-01', '2026-12-12', freshDb)).toEqual(originalReport);
      expect(listPendingByOwner(freshDb)).toEqual(originalPending);
    } finally {
      freshSqlite.close();
    }
  });

  test('pullRestore and restoreBackupData never overwrite a non-empty local database', async () => {
    const { client, store } = createFakeSupabase();
    store.owners.set('cloud-owner-1', {
      id: globalThis.crypto.randomUUID(),
      name: 'Cloud Owner',
      mobile: '9999988888',
      village: null,
      created_at: 1000,
      updated_at: 1000,
      deleted: 0,
      synced_at: 1000,
    });

    // Local DB already has one visit
    createVisit(
      {
        ownerName: 'Local Owner',
        mobile: '9811111111',
        visitDate: '2026-12-12',
        disease: 'Checkup',
        totalFee: parseRupees(500),
      },
      db
    );

    const restoreRes = await pullRestore({
      supabase: client,
      database: db,
      persistLastBackup: false,
    });
    expect(restoreRes.status).toBe('skipped-non-empty');
    expect(db.select().from(owners).all()).toHaveLength(1);
    expect(db.select().from(owners).all()[0]?.name).toBe('Local Owner');

    const directGuard = restoreBackupData(
      {
        owners: Array.from(store.owners.values()) as schema.Owner[],
        visits: [],
        payments: [],
        syncedAt: Date.now(),
      },
      db
    );
    expect(directGuard.restored).toBe(false);
    expect(directGuard.reason).toBe('local-not-empty');
  });

  test('pullRestore returns empty-cloud when cloud has no rows for signed-in vet', async () => {
    const { client } = createFakeSupabase();
    const res = await pullRestore({
      supabase: client,
      database: db,
      persistLastBackup: false,
    });
    expect(res.status).toBe('empty-cloud');
    expect(res.counts).toEqual({ owners: 0, visits: 0, payments: 0 });
  });

  test('pushBackup and pullRestore preserve owner livestock_count updates', async () => {
    const { client, store } = createFakeSupabase();
    const owner = createOwner(
      {
        name: 'Dinkar Pawar',
        mobile: '9850011223',
        village: 'Indapur',
        livestockCount: 12,
      },
      db
    );

    const firstPush = await pushBackup({
      supabase: client,
      database: db,
      persistLastBackup: false,
    });
    expect(firstPush.status).toBe('synced');
    expect(store.owners.get(owner.id)?.livestock_count).toBe(12);

    updateOwner(
      {
        ownerId: owner.id,
        name: 'Dinkar Pawar',
        mobile: '9850011223',
        village: 'Indapur',
        livestockCount: 15,
      },
      db
    );
    const secondPush = await pushBackup({
      supabase: client,
      database: db,
      persistLastBackup: false,
    });
    expect(secondPush.status).toBe('synced');
    expect(store.owners.get(owner.id)?.livestock_count).toBe(15);

    // Restore into a fresh DB
    const restoreSqlite = new sqlModule.Database();
    restoreSqlite.run('PRAGMA foreign_keys = ON;');
    for (const entry of migrations.journal.entries) {
      const key = `m${entry.idx.toString().padStart(4, '0')}` as keyof typeof migrations.migrations;
      const sqlText = migrations.migrations[key];
      for (const statement of sqlText.split('--> statement-breakpoint')) {
        const trimmed = statement.trim();
        if (trimmed) {
          restoreSqlite.run(trimmed);
        }
      }
    }
    const restoreDb = drizzle(restoreSqlite, { schema }) as AppDatabase;

    const restored = await pullRestore({
      supabase: client,
      database: restoreDb,
      persistLastBackup: false,
    });
    expect(restored.status).toBe('restored');
    const restoredOwners = restoreDb.select().from(owners).all();
    expect(restoredOwners).toHaveLength(1);
    expect(restoredOwners[0]?.livestock_count).toBe(15);

    restoreSqlite.close();
  });
});
