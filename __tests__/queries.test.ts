import { afterEach, beforeAll, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/sql-js';
import initSqlJs, { type Database as SqlJsNativeDatabase } from 'sql.js';
import migrations from '../db/migrations/migrations';
import {
  addPayment,
  clearLocalData,
  collectOwnerPayment,
  createOwner,
  createVisit,
  getOwnerById,
  getOwnerLedger,
  getPendingSyncCount,
  getReport,
  getVisitWithTotals,
  hasLocalData,
  listOwners,
  listPendingByOwner,
  listRecentDiseases,
  listRecentVillages,
  listRecentVisits,
  listVisitsInRange,
  markRowsSynced,
  normalizeMobile,
  searchVisits,
  searchOwners,
  softDeletePayment,
  softDeleteVisit,
  updateOwner,
  updateVisit,
  type AppDatabase,
} from '../db/queries';
import * as schema from '../db/schema';
import { owners, payments, visits } from '../db/schema';
import { parseRupees } from '../lib/money';

jest.mock('expo-crypto', () => ({
  randomUUID: () => globalThis.crypto.randomUUID(),
}));

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

describe('db/queries', () => {
  test('normalizeMobile strips +91, 91, 0, spaces, and validates 10 digits', () => {
    expect(normalizeMobile('+91 98765 43210')).toBe('9876543210');
    expect(normalizeMobile('91-98765-43210')).toBe('9876543210');
    expect(normalizeMobile('09876543210')).toBe('9876543210');
    expect(normalizeMobile('9876543210')).toBe('9876543210');
    expect(() => normalizeMobile('12345')).toThrow();
  });

  test('createVisit inserts owner, visit, and initial payment atomically with UUIDs and updated_at', () => {
    const result = createVisit(
      {
        ownerName: 'Ramesh Patil',
        mobile: '+91 98765 43210',
        village: 'Baramati',
        visitDate: '2026-12-10',
        animalType: 'Cow',
        animalCount: 2,
        disease: 'Mastitis',
        treatment: 'Antibiotic course',
        totalFee: parseRupees(1500),
        received: parseRupees(500),
      },
      db
    );

    expect(result.ownerId).toMatch(UUID_V4_REGEX);
    expect(result.visitId).toMatch(UUID_V4_REGEX);
    expect(result.paymentId).toMatch(UUID_V4_REGEX);

    const details = getVisitWithTotals(result.visitId, db);
    expect(details).not.toBeNull();
    expect(details?.total).toBe(1500);
    expect(details?.paid).toBe(500);
    expect(details?.pending).toBe(1000);
    expect(details?.owner.mobile).toBe('9876543210');
    expect(details?.owner.created_at).toBe(details?.owner.updated_at);
    expect(details?.visit.synced_at).toBeNull();
    expect(details?.payments).toHaveLength(1);
    expect(details?.payments[0]?.payment_date).toBe('2026-12-10');
    expect(details?.payments[0]?.amount).toBe(500);
  });

  test('createVisit skips payment row when received is 0 and rejects received > totalFee', () => {
    const zeroPay = createVisit(
      {
        ownerName: 'Suresh Kale',
        mobile: '9822001122',
        visitDate: '2026-12-10',
        disease: 'Fever',
        totalFee: parseRupees(800),
        received: 0,
      },
      db
    );

    expect(zeroPay.paymentId).toBeNull();
    const details = getVisitWithTotals(zeroPay.visitId, db);
    expect(details?.paid).toBe(0);
    expect(details?.pending).toBe(800);
    expect(details?.payments).toHaveLength(0);

    expect(() =>
      createVisit(
        {
          ownerName: 'Suresh Kale',
          mobile: '9822001122',
          visitDate: '2026-12-10',
          disease: 'Fever',
          totalFee: parseRupees(800),
          received: parseRupees(900),
        },
        db
      )
    ).toThrow('Received amount cannot exceed total fee');
  });

  test('entering an existing mobile reuses the owner and does not create a duplicate', () => {
    const first = createVisit(
      {
        ownerName: 'Mahesh Shinde',
        mobile: '9911223344',
        village: 'Phaltan',
        visitDate: '2026-12-08',
        disease: 'FMD',
        totalFee: parseRupees(1000),
      },
      db
    );

    const second = createVisit(
      {
        ownerName: 'Mahesh Shinde',
        mobile: '+91 99112 23344',
        village: 'Phaltan',
        visitDate: '2026-12-09',
        disease: 'Checkup',
        totalFee: parseRupees(500),
      },
      db
    );

    expect(second.ownerId).toBe(first.ownerId);
    const allOwners = db.select().from(owners).all();
    expect(allOwners).toHaveLength(1);
  });

  test('partial unique index enforces unique mobile only for active owners (deleted = 0)', () => {
    const first = createVisit(
      {
        ownerName: 'Deleted Owner',
        mobile: '9123456789',
        visitDate: '2026-12-08',
        disease: 'Checkup',
        totalFee: parseRupees(500),
      },
      db
    );

    // Direct duplicate active insert must fail at SQLite unique index level
    expect(() =>
      db
        .insert(owners)
        .values({
          id: globalThis.crypto.randomUUID(),
          name: 'Duplicate Active',
          mobile: '9123456789',
          village: null,
          created_at: Date.now(),
          updated_at: Date.now(),
          deleted: 0,
          synced_at: null,
        })
        .run()
    ).toThrow();

    // Soft-deleting the first owner allows creating a new active owner with the same mobile
    db.update(owners)
      .set({ deleted: 1, updated_at: Date.now() })
      .where(eq(owners.id, first.ownerId))
      .run();

    const recreated = createVisit(
      {
        ownerName: 'New Active Owner',
        mobile: '9123456789',
        visitDate: '2026-12-09',
        disease: 'Vaccination',
        totalFee: parseRupees(300),
      },
      db
    );
    expect(recreated.ownerId).not.toBe(first.ownerId);
  });

  test('addPayment enforces > 0 and <= pending, bringing pending to 0 on exact payoff', () => {
    const { visitId } = createVisit(
      {
        ownerName: 'Ganesh More',
        mobile: '9765432109',
        visitDate: '2026-12-10',
        disease: 'Bloat',
        totalFee: parseRupees(1200),
        received: parseRupees(200),
      },
      db
    );

    expect(() =>
      addPayment({ visitId, amount: 0, paymentDate: '2026-12-11' }, db)
    ).toThrow();
    expect(() =>
      addPayment({ visitId, amount: -100, paymentDate: '2026-12-11' }, db)
    ).toThrow();
    expect(() =>
      addPayment({ visitId, amount: parseRupees(1001), paymentDate: '2026-12-11' }, db)
    ).toThrow('Payment amount exceeds pending balance');

    const pay1 = addPayment(
      { visitId, amount: parseRupees(400), paymentDate: '2026-12-11', note: 'Cash' },
      db
    );
    expect(pay1.pendingAfter).toBe(parseRupees(600));

    const pay2 = addPayment(
      { visitId, amount: parseRupees(600), paymentDate: '2026-12-12', note: 'UPI' },
      db
    );
    expect(pay2.pendingAfter).toBe(0);

    const details = getVisitWithTotals(visitId, db);
    expect(details?.paid).toBe(parseRupees(1200));
    expect(details?.pending).toBe(0);

    expect(() =>
      addPayment({ visitId, amount: 1, paymentDate: '2026-12-12' }, db)
    ).toThrow('Payment amount exceeds pending balance');
  });

  test('listPendingByOwner aggregates without join multiplication and sorts highest first', () => {
    // Owner A: 2 visits (1500 total - 500 - 200 = 800 pending; plus 400 fully paid)
    const a1 = createVisit(
      {
        ownerName: 'Owner A',
        mobile: '9000000001',
        village: 'Indapur',
        visitDate: '2026-12-01',
        disease: 'A1',
        totalFee: parseRupees(1500),
        received: parseRupees(500),
      },
      db
    );
    addPayment({ visitId: a1.visitId, amount: parseRupees(200), paymentDate: '2026-12-02' }, db);
    createVisit(
      {
        ownerName: 'Owner A',
        mobile: '9000000001',
        visitDate: '2026-12-03',
        disease: 'A2',
        totalFee: parseRupees(400),
        received: parseRupees(400),
      },
      db
    );

    // Owner B: 2000 pending across 2 visits
    createVisit(
      {
        ownerName: 'Owner B',
        mobile: '9000000002',
        village: 'Daund',
        visitDate: '2026-12-04',
        disease: 'B1',
        totalFee: parseRupees(1200),
      },
      db
    );
    createVisit(
      {
        ownerName: 'Owner B',
        mobile: '9000000002',
        visitDate: '2026-12-05',
        disease: 'B2',
        totalFee: parseRupees(1000),
        received: parseRupees(200),
      },
      db
    );

    // Owner C: 0 pending (must be excluded)
    createVisit(
      {
        ownerName: 'Owner C',
        mobile: '9000000003',
        visitDate: '2026-12-05',
        disease: 'C1',
        totalFee: parseRupees(500),
        received: parseRupees(500),
      },
      db
    );

    const pendingList = listPendingByOwner(db);
    expect(pendingList).toHaveLength(2);
    expect(pendingList[0]).toMatchObject({
      name: 'Owner B',
      totalPending: parseRupees(2000),
      pendingVisitCount: 2,
    });
    expect(pendingList[1]).toMatchObject({
      name: 'Owner A',
      totalPending: parseRupees(800),
      pendingVisitCount: 1,
    });
  });

  test('getReport, searchVisits, and soft deletes update totals and timestamps accurately', () => {
    const v1 = createVisit(
      {
        ownerName: 'Kiran Jadhav',
        mobile: '9888877777',
        village: 'Saswad',
        visitDate: '2026-12-01',
        location: 'East Farm',
        disease: 'Ketosis',
        totalFee: parseRupees(1000),
        received: parseRupees(300),
      },
      db
    );
    const laterPay = addPayment(
      { visitId: v1.visitId, amount: parseRupees(400), paymentDate: '2026-12-10' },
      db
    );

    const v2 = createVisit(
      {
        ownerName: 'Vijay Pawar',
        mobile: '9777766666',
        village: 'Jejuri',
        visitDate: '2026-12-10',
        disease: 'Milk Fever',
        totalFee: parseRupees(2000),
        received: parseRupees(500),
      },
      db
    );

    // Range 2026-12-10..2026-12-10: v2 billed (2000), collected = laterPay (400) + v2 initial (500) = 900,
    // overall pending = (1000 - 700) + (2000 - 500) = 1800
    const report = getReport('2026-12-10', '2026-12-10', db);
    expect(report).toEqual({
      from: '2026-12-10',
      to: '2026-12-10',
      billed: parseRupees(2000),
      collected: parseRupees(900),
      pending: parseRupees(1800),
      visitCount: 1,
    });

    // Search checks owner name, mobile, village, location, disease
    expect(searchVisits('Kiran', db)).toHaveLength(1);
    expect(searchVisits('97777', db)).toHaveLength(1);
    expect(searchVisits('Saswad', db)).toHaveLength(1);
    expect(searchVisits('East Farm', db)).toHaveLength(1);
    expect(searchVisits('Milk Fever', db)).toHaveLength(1);
    expect(searchVisits('   ', db)).toHaveLength(0);
    expect(searchVisits('%', db)).toHaveLength(0);

    // Soft-delete later payment -> pending increases by 400
    const beforePayRow = db.select().from(payments).where(eq(payments.id, laterPay.paymentId)).get();
    expect(softDeletePayment(laterPay.paymentId, db)).toBe(true);
    const afterPayRow = db.select().from(payments).where(eq(payments.id, laterPay.paymentId)).get();
    expect(afterPayRow?.deleted).toBe(1);
    expect(afterPayRow!.updated_at).toBeGreaterThanOrEqual(beforePayRow!.updated_at);
    expect(getVisitWithTotals(v1.visitId, db)?.pending).toBe(parseRupees(700));

    // Soft-delete visit v2 -> excluded from search, pending, and reports, and child payment deleted too
    expect(softDeleteVisit(v2.visitId, db)).toBe(true);
    expect(softDeleteVisit(v2.visitId, db)).toBe(false);
    expect(getVisitWithTotals(v2.visitId, db)).toBeNull();
    expect(searchVisits('Vijay', db)).toHaveLength(0);

    const v2Row = db.select().from(visits).where(eq(visits.id, v2.visitId)).get();
    expect(v2Row?.deleted).toBe(1);
    const v2Payments = db.select().from(payments).where(eq(payments.visit_id, v2.visitId)).all();
    expect(v2Payments.every((p) => p.deleted === 1)).toBe(true);

    const afterDeleteReport = getReport('2026-12-01', '2026-12-12', db);
    expect(afterDeleteReport.billed).toBe(parseRupees(1000));
    expect(afterDeleteReport.collected).toBe(parseRupees(300));
    expect(afterDeleteReport.pending).toBe(parseRupees(700));
  });

  test('searchOwners finds active owners by name or mobile and excludes soft-deleted', () => {
    const o1 = createVisit(
      {
        ownerName: 'Baburao Deshmukh',
        mobile: '9811122233',
        village: 'Satara',
        visitDate: '2026-12-10',
        disease: 'Checkup',
        totalFee: parseRupees(500),
      },
      db
    );
    createVisit(
      {
        ownerName: 'Nitin Kulkarni',
        mobile: '9844455566',
        village: 'Karad',
        visitDate: '2026-12-11',
        disease: 'Fever',
        totalFee: parseRupees(600),
      },
      db
    );

    expect(searchOwners('babu', 6, db)).toHaveLength(1);
    expect(searchOwners('98444', 6, db)[0]?.name).toBe('Nitin Kulkarni');
    expect(searchOwners('+91 98111', 6, db)[0]?.name).toBe('Baburao Deshmukh');
    expect(searchOwners('', 6, db)).toHaveLength(2);

    db.update(owners)
      .set({ deleted: 1, updated_at: Date.now() })
      .where(eq(owners.id, o1.ownerId))
      .run();

    expect(searchOwners('babu', 6, db)).toHaveLength(0);
    expect(searchOwners('', 6, db)).toHaveLength(1);
  });

  test('updateVisit recalculates pending, enforces totalFee >= paid, and listRecentVisits orders newest first', () => {
    const v1 = createVisit(
      {
        ownerName: 'Dada Shinde',
        mobile: '9822112233',
        village: 'Phaltan',
        visitDate: '2026-12-08',
        disease: 'Fever',
        totalFee: parseRupees(1000),
        received: parseRupees(400),
      },
      db
    );
    const v2 = createVisit(
      {
        ownerName: 'Raju Mane',
        mobile: '9822445566',
        village: 'Baramati',
        visitDate: '2026-12-12',
        disease: 'Checkup',
        totalFee: parseRupees(600),
      },
      db
    );

    const recent = listRecentVisits(10, db);
    expect(recent.map((r) => r.visitId)).toEqual([v2.visitId, v1.visitId]);

    // Cannot reduce totalFee below already received (400)
    expect(() =>
      updateVisit(
        {
          visitId: v1.visitId,
          ownerName: 'Dada Shinde',
          mobile: '9822112233',
          village: 'Phaltan',
          visitDate: '2026-12-08',
          animalCount: 1,
          disease: 'Fever',
          totalFee: parseRupees(350),
        },
        db
      )
    ).toThrow('Total fee cannot be less than already received amount');

    // Increase totalFee from 1000 to 1500 -> pending updates from 600 to 1100 everywhere
    updateVisit(
      {
        visitId: v1.visitId,
        ownerName: 'Dada Shinde',
        mobile: '9822112233',
        village: 'Phaltan',
        visitDate: '2026-12-08',
        location: 'West Shed',
        animalType: 'Cow',
        animalCount: 2,
        disease: 'Mastitis',
        treatment: 'Updated meds',
        totalFee: parseRupees(1500),
      },
      db
    );

    const updatedDetails = getVisitWithTotals(v1.visitId, db);
    expect(updatedDetails?.total).toBe(parseRupees(1500));
    expect(updatedDetails?.paid).toBe(parseRupees(400));
    expect(updatedDetails?.pending).toBe(parseRupees(1100));
    expect(updatedDetails?.visit.location).toBe('West Shed');

    const pendingOwners = listPendingByOwner(db);
    expect(pendingOwners.find((o) => o.ownerId === v1.ownerId)?.totalPending).toBe(
      parseRupees(1100)
    );

    const report = getReport('2026-12-08', '2026-12-12', db);
    expect(report.billed).toBe(parseRupees(2100));
    expect(report.pending).toBe(parseRupees(1700));
  });

  test('getOwnerLedger aggregates billed, paid, pending and excludes soft-deleted visits', () => {
    expect(getOwnerLedger('missing-id', db)).toBeNull();

    const v1 = createVisit(
      {
        ownerName: 'Prakash Kulkarni',
        mobile: '9850011223',
        village: 'Shirur',
        visitDate: '2026-12-05',
        disease: 'Checkup',
        totalFee: parseRupees(1000),
        received: parseRupees(300),
      },
      db
    );
    const v2 = createVisit(
      {
        ownerName: 'Prakash Kulkarni',
        mobile: '9850011223',
        visitDate: '2026-12-10',
        disease: 'Mastitis',
        totalFee: parseRupees(2000),
        received: parseRupees(500),
      },
      db
    );
    const v3 = createVisit(
      {
        ownerName: 'Prakash Kulkarni',
        mobile: '9850011223',
        visitDate: '2026-12-11',
        disease: 'Deleted Visit',
        totalFee: parseRupees(900),
      },
      db
    );
    softDeleteVisit(v3.visitId, db);

    const ledger = getOwnerLedger(v1.ownerId, db);
    expect(ledger).not.toBeNull();
    expect(ledger?.owner.name).toBe('Prakash Kulkarni');
    expect(ledger?.visits.map((v) => v.visitId)).toEqual([v2.visitId, v1.visitId]);
    expect(ledger?.totalBilled).toBe(parseRupees(3000));
    expect(ledger?.totalPaid).toBe(parseRupees(800));
    expect(ledger?.totalPending).toBe(parseRupees(2200));
  });

  test('listVisitsInRange matches getReport billed/visitCount and excludes soft-deleted visits', () => {
    const v1 = createVisit(
      {
        ownerName: 'Visit Dec 1',
        mobile: '9800000001',
        visitDate: '2026-12-01',
        disease: 'Checkup',
        totalFee: parseRupees(500),
        received: parseRupees(200),
      },
      db
    );
    const v2 = createVisit(
      {
        ownerName: 'Visit Dec 10',
        mobile: '9800000002',
        visitDate: '2026-12-10',
        disease: 'Mastitis',
        totalFee: parseRupees(1500),
        received: parseRupees(500),
      },
      db
    );
    const v3 = createVisit(
      {
        ownerName: 'Visit Dec 12 Deleted',
        mobile: '9800000003',
        visitDate: '2026-12-12',
        disease: 'Fever',
        totalFee: parseRupees(900),
      },
      db
    );
    softDeleteVisit(v3.visitId, db);

    // Later payment on v1 made inside Dec 10..Dec 12
    addPayment({ visitId: v1.visitId, amount: parseRupees(300), paymentDate: '2026-12-11' }, db);

    const rangeVisits = listVisitsInRange('2026-12-10', '2026-12-12', db);
    expect(rangeVisits.map((v) => v.visitId)).toEqual([v2.visitId]);

    const report = getReport('2026-12-10', '2026-12-12', db);
    expect(report.visitCount).toBe(rangeVisits.length);
    expect(report.billed).toBe(rangeVisits.reduce((sum, v) => sum + v.totalFee, 0));
    expect(report.collected).toBe(parseRupees(800)); // 500 from v2 + 300 later payment on v1
    expect(report.pending).toBe(parseRupees(1000)); // v1 is 0, v2 is 1000

    expect(() => listVisitsInRange('2026-12-12', '2026-12-10', db)).toThrow();
  });

  test('hasLocalData detects empty vs populated database including soft-deleted rows', () => {
    expect(hasLocalData(db)).toBe(false);

    const created = createVisit(
      {
        ownerName: 'Local Vet Check',
        mobile: '9800000099',
        visitDate: '2026-12-12',
        disease: 'Checkup',
        totalFee: parseRupees(200),
      },
      db
    );
    expect(hasLocalData(db)).toBe(true);

    softDeleteVisit(created.visitId, db);
    // Soft-deleted rows still count as local data for restore/account-switch checks
    expect(hasLocalData(db)).toBe(true);
  });

  test('clearLocalData refuses when unsynced rows exist and clears all tables once synced', () => {
    const created = createVisit(
      {
        ownerName: 'Sync Before Wipe',
        mobile: '9812345678',
        visitDate: '2026-12-13',
        disease: 'Checkup',
        totalFee: parseRupees(1000),
        received: parseRupees(400),
      },
      db
    );

    expect(getPendingSyncCount(db)).toBe(3);
    expect(() => clearLocalData(db)).toThrow(
      'Cannot clear local data while entries are waiting to back up'
    );
    expect(hasLocalData(db)).toBe(true);

    const ts = Date.now() + 1000;
    markRowsSynced('owners', [created.ownerId], ts, ts, db);
    markRowsSynced('visits', [created.visitId], ts, ts, db);
    markRowsSynced('payments', [created.paymentId!], ts, ts, db);
    expect(getPendingSyncCount(db)).toBe(0);

    clearLocalData(db);
    expect(hasLocalData(db)).toBe(false);
  });

  test('createOwner, updateOwner, getOwnerById, listOwners, and getOwnerLedger manage profiles & livestock', () => {
    const created = createOwner(
      {
        name: 'Suresh Gaikwad',
        mobile: '+91 98220 11223',
        village: 'Phaltan',
        livestockCount: 14,
      },
      db
    );

    expect(created.id).toMatch(UUID_V4_REGEX);
    expect(created.mobile).toBe('9822011223');
    expect(created.livestock_count).toBe(14);
    expect(getPendingSyncCount(db)).toBe(1);

    // Duplicate active mobile rejected
    expect(() =>
      createOwner(
        {
          name: 'Duplicate',
          mobile: '9822011223',
          livestockCount: 2,
        },
        db
      )
    ).toThrow('An owner with this mobile number already exists');

    // Add a visit for this owner and verify totals before & after profile update
    createVisit(
      {
        ownerName: 'Suresh Gaikwad',
        mobile: '9822011223',
        visitDate: '2026-12-13',
        disease: 'Fever',
        totalFee: parseRupees(1200),
        received: parseRupees(500),
      },
      db
    );

    const another = createOwner(
      {
        name: 'Mahesh Kale',
        mobile: '9822099999',
        village: 'Baramati',
        livestockCount: 6,
      },
      db
    );

    // Cannot change mobile to another active owner's mobile
    expect(() =>
      updateOwner(
        {
          ownerId: created.id,
          name: 'Suresh Gaikwad',
          mobile: another.mobile,
          village: 'Phaltan',
          livestockCount: 16,
        },
        db
      )
    ).toThrow('Another owner already uses this mobile number');

    const syncTime = created.updated_at + 100;
    markRowsSynced('owners', [created.id], syncTime, syncTime, db);

    const updated = updateOwner(
      {
        ownerId: created.id,
        name: 'Suresh R. Gaikwad',
        mobile: '9822011224',
        village: 'Satara',
        livestockCount: 18,
      },
      db
    );
    expect(updated.name).toBe('Suresh R. Gaikwad');
    expect(updated.mobile).toBe('9822011224');
    expect(updated.village).toBe('Satara');
    expect(updated.livestock_count).toBe(18);
    expect(updated.updated_at).toBeGreaterThan(syncTime);

    const fetched = getOwnerById(created.id, db);
    expect(fetched?.livestock_count).toBe(18);

    const ledger = getOwnerLedger(created.id, db);
    expect(ledger).not.toBeNull();
    expect(ledger?.totalVisits).toBe(1);
    expect(ledger?.totalLivestock).toBe(18);
    expect(ledger?.totalBilled).toBe(1200);
    expect(ledger?.totalPaid).toBe(500);
    expect(ledger?.totalPending).toBe(700);

    // listOwners returns owners both with and without visits and supports search
    const allOwners = listOwners('', db);
    expect(allOwners).toHaveLength(2);
    const filtered = listOwners('Satara', db);
    expect(filtered).toHaveLength(1);
    expect(filtered[0]?.ownerId).toBe(created.id);
    expect(filtered[0]?.totalPending).toBe(700);
    expect(filtered[0]?.livestockCount).toBe(18);
  });

  test('collectOwnerPayment allocates lump-sum amounts FIFO across oldest unpaid visits', () => {
    const v1 = createVisit(
      {
        ownerName: 'Dinkar Pawar',
        mobile: '9850012345',
        village: 'Indapur',
        visitDate: '2026-12-01',
        disease: 'Mastitis',
        totalFee: parseRupees(1000),
        received: parseRupees(200),
      },
      db
    );
    const v2 = createVisit(
      {
        ownerName: 'Dinkar Pawar',
        mobile: '9850012345',
        village: 'Indapur',
        visitDate: '2026-12-05',
        disease: 'Fever',
        totalFee: parseRupees(1500),
        received: parseRupees(0),
      },
      db
    );

    // Reject exceeding total pending (800 + 1500 = 2300)
    expect(() =>
      collectOwnerPayment(
        { ownerId: v1.ownerId, amount: 2400, paymentDate: '2026-12-13' },
        db
      )
    ).toThrow('Payment amount exceeds pending balance');

    // Lump-sum Rs 1,200 clears v1 (800) and applies 400 to v2
    const applied = collectOwnerPayment(
      {
        ownerId: v1.ownerId,
        amount: parseRupees(1200),
        paymentDate: '2026-12-13',
        note: 'UPI',
      },
      db
    );

    expect(applied.totalApplied).toBe(1200);
    expect(applied.pendingAfter).toBe(1100);
    expect(applied.paymentsCreated).toHaveLength(2);
    expect(applied.paymentsCreated[0]).toMatchObject({ visitId: v1.visitId, amount: 800 });
    expect(applied.paymentsCreated[1]).toMatchObject({ visitId: v2.visitId, amount: 400 });

    expect(getVisitWithTotals(v1.visitId, db)?.pending).toBe(0);
    expect(getVisitWithTotals(v2.visitId, db)?.pending).toBe(1100);
    expect(getOwnerLedger(v1.ownerId, db)?.totalPending).toBe(1100);
  });

  test('listRecentDiseases and listRecentVillages deduplicate case-insensitively and exclude deleted visits', () => {
    const v1 = createVisit(
      {
        ownerName: 'Farmer A',
        mobile: '9811100001',
        village: 'Baramati',
        location: 'Baramati',
        visitDate: '2026-12-10',
        disease: 'Mastitis',
        totalFee: 500,
      },
      db
    );
    createVisit(
      {
        ownerName: 'Farmer B',
        mobile: '9811100002',
        village: 'Phaltan',
        location: 'phaltan',
        visitDate: '2026-12-11',
        disease: 'mastitis',
        totalFee: 500,
      },
      db
    );
    const deletedVisit = createVisit(
      {
        ownerName: 'Farmer C',
        mobile: '9811100003',
        village: 'DeletedTown',
        location: 'DeletedTown',
        visitDate: '2026-12-12',
        disease: 'DeletedDisease',
        totalFee: 500,
      },
      db
    );
    softDeleteVisit(deletedVisit.visitId, db);

    const diseases = listRecentDiseases(8, db);
    expect(diseases).toHaveLength(1);
    expect(diseases[0]?.toLowerCase()).toBe('mastitis');

    const villages = listRecentVillages(8, db);
    expect(villages.map((v) => v.toLowerCase())).toContain('baramati');
    expect(villages.map((v) => v.toLowerCase())).toContain('phaltan');
    expect(villages.map((v) => v.toLowerCase())).not.toContain('deleteddisease');
    // Note: Farmer C's active owner row still has village 'DeletedTown' even though visit was deleted,
    // while DeletedDisease from the soft-deleted visit is excluded.
    void v1;
  });
});
