import type { SQL } from 'drizzle-orm';
import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import { isValidDateString, nowEpochMs, todayIST } from '../lib/dates';
import { generateUUID } from '../lib/uuid';
import * as schema from './schema';
import { owners, payments, visits, type Owner, type Payment, type Visit } from './schema';

export type AppDatabase = BaseSQLiteDatabase<'sync', any, typeof schema>;

type DbWriteListener = () => void;
const dbWriteListeners = new Set<DbWriteListener>();

/**
 * Registers a listener invoked after local SQLite mutations (used by sync and UI status).
 */
export function subscribeToDbWrites(listener: DbWriteListener): () => void {
  dbWriteListeners.add(listener);
  return () => {
    dbWriteListeners.delete(listener);
  };
}

function notifyDbWrite(): void {
  for (const listener of dbWriteListeners) {
    listener();
  }
}

function getDefaultDb(): AppDatabase {
  // Lazy require keeps unit tests decoupled from native expo-sqlite initialization.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('./client') as typeof import('./client')).db;
}

function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer in rupees`);
  }
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${label} must be a positive integer`);
  }
}

/**
 * Normalizes an Indian mobile number by stripping whitespace, formatting characters,
 * leading +91 / 91 (12-digit), or leading 0 (11-digit), and requires exactly 10 digits.
 */
export function normalizeMobile(raw: string): string {
  let cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('+91')) {
    cleaned = cleaned.slice(3);
  } else if (cleaned.length === 12 && cleaned.startsWith('91')) {
    cleaned = cleaned.slice(2);
  } else if (cleaned.length === 11 && cleaned.startsWith('0')) {
    cleaned = cleaned.slice(1);
  }
  if (!/^\d{10}$/.test(cleaned)) {
    throw new Error('Mobile number must be 10 digits');
  }
  return cleaned;
}

export interface CreateVisitInput {
  ownerName: string;
  mobile: string;
  village?: string | null;
  visitDate?: string;
  location?: string | null;
  animalType?: string | null;
  animalCount?: number;
  disease: string;
  treatment?: string | null;
  totalFee: number;
  received?: number;
  paymentNote?: string | null;
}

export interface CreateVisitResult {
  visitId: string;
  ownerId: string;
  paymentId: string | null;
}

type DbTx = Parameters<Parameters<AppDatabase['transaction']>[0]>[0];

function findOrCreateActiveOwner(
  tx: DbTx,
  params: { ownerName: string; mobile: string; village: string | null; now: number }
): string {
  const existingOwner = tx
    .select()
    .from(owners)
    .where(and(eq(owners.mobile, params.mobile), eq(owners.deleted, 0)))
    .get();

  if (existingOwner) {
    return existingOwner.id;
  }

  const ownerId = generateUUID();
  tx.insert(owners)
    .values({
      id: ownerId,
      name: params.ownerName,
      mobile: params.mobile,
      village: params.village,
      livestock_count: 0,
      created_at: params.now,
      updated_at: params.now,
      deleted: 0,
      synced_at: null,
    })
    .run();

  return ownerId;
}

/**
 * In a single transaction:
 * 1. Finds an active (non-deleted) owner by normalized mobile, or creates one.
 * 2. Inserts the visit.
 * 3. Inserts a payment row dated visitDate if received > 0.
 */
export function createVisit(
  input: CreateVisitInput,
  database: AppDatabase = getDefaultDb()
): CreateVisitResult {
  const ownerName = input.ownerName.trim();
  if (!ownerName) {
    throw new Error('Owner name is required');
  }
  const disease = input.disease.trim();
  if (!disease) {
    throw new Error('Disease is required');
  }

  const normalizedMobile = normalizeMobile(input.mobile);
  const visitDate = input.visitDate ?? todayIST();
  if (!isValidDateString(visitDate)) {
    throw new Error(`Invalid visit date: "${visitDate}"`);
  }

  const animalCount = input.animalCount ?? 1;
  assertPositiveInteger(animalCount, 'Animal count');

  assertNonNegativeInteger(input.totalFee, 'Total fee');
  const received = input.received ?? 0;
  assertNonNegativeInteger(received, 'Received amount');

  if (received > input.totalFee) {
    throw new Error('Received amount cannot exceed total fee');
  }

  const village = input.village?.trim() || null;
  const location = input.location?.trim() || null;
  const animalType = input.animalType?.trim() || null;
  const treatment = input.treatment?.trim() || null;
  const paymentNote = input.paymentNote?.trim() || null;

  const result = database.transaction((tx) => {
    const now = nowEpochMs();
    const ownerId = findOrCreateActiveOwner(tx, {
      ownerName,
      mobile: normalizedMobile,
      village,
      now,
    });

    const visitId = generateUUID();
    tx.insert(visits)
      .values({
        id: visitId,
        owner_id: ownerId,
        visit_date: visitDate,
        location,
        animal_type: animalType,
        animal_count: animalCount,
        disease,
        treatment,
        total_fee: input.totalFee,
        created_at: now,
        updated_at: now,
        deleted: 0,
        synced_at: null,
      })
      .run();

    let paymentId: string | null = null;
    if (received > 0) {
      paymentId = generateUUID();
      tx.insert(payments)
        .values({
          id: paymentId,
          visit_id: visitId,
          payment_date: visitDate,
          amount: received,
          note: paymentNote,
          created_at: now,
          updated_at: now,
          deleted: 0,
          synced_at: null,
        })
        .run();
    }

    return { visitId, ownerId, paymentId };
  });

  notifyDbWrite();
  return result;
}

export interface AddPaymentInput {
  visitId: string;
  amount: number;
  paymentDate?: string;
  note?: string | null;
}

export interface AddPaymentResult {
  paymentId: string;
  pendingAfter: number;
}

/**
 * Adds a payment against a non-deleted visit.
 * Rejects if amount <= 0 or if amount exceeds the visit's current pending balance.
 */
export function addPayment(
  input: AddPaymentInput,
  database: AppDatabase = getDefaultDb()
): AddPaymentResult {
  assertPositiveInteger(input.amount, 'Payment amount');

  const paymentDate = input.paymentDate ?? todayIST();
  if (!isValidDateString(paymentDate)) {
    throw new Error(`Invalid payment date: "${paymentDate}"`);
  }

  const note = input.note?.trim() || null;

  const result = database.transaction((tx) => {
    const visit = tx
      .select()
      .from(visits)
      .where(and(eq(visits.id, input.visitId), eq(visits.deleted, 0)))
      .get();

    if (!visit) {
      throw new Error('Visit not found');
    }

    const paidRow = tx
      .select({
        paid: sql<number>`COALESCE(SUM(${payments.amount}), 0)`,
      })
      .from(payments)
      .where(and(eq(payments.visit_id, input.visitId), eq(payments.deleted, 0)))
      .get();

    const paid = Number(paidRow?.paid ?? 0);
    const pending = visit.total_fee - paid;

    if (input.amount > pending) {
      throw new Error('Payment amount exceeds pending balance');
    }

    const now = nowEpochMs();
    const paymentId = generateUUID();

    tx.insert(payments)
      .values({
        id: paymentId,
        visit_id: input.visitId,
        payment_date: paymentDate,
        amount: input.amount,
        note,
        created_at: now,
        updated_at: now,
        deleted: 0,
        synced_at: null,
      })
      .run();

    return {
      paymentId,
      pendingAfter: pending - input.amount,
    };
  });

  notifyDbWrite();
  return result;
}

export interface CollectOwnerPaymentInput {
  ownerId: string;
  amount: number;
  paymentDate?: string;
  note?: string | null;
}

export interface CollectOwnerPaymentResult {
  ownerId: string;
  totalApplied: number;
  pendingAfter: number;
  paymentsCreated: Array<{
    paymentId: string;
    visitId: string;
    amount: number;
  }>;
}

/**
 * Applies a lump-sum owner payment across the owner's oldest unpaid visits (FIFO)
 * inside one SQLite transaction. Rejects if amount <= 0 or exceeds total owner pending.
 */
export function collectOwnerPayment(
  input: CollectOwnerPaymentInput,
  database: AppDatabase = getDefaultDb()
): CollectOwnerPaymentResult {
  assertPositiveInteger(input.amount, 'Payment amount');

  const paymentDate = input.paymentDate ?? todayIST();
  if (!isValidDateString(paymentDate)) {
    throw new Error(`Invalid payment date: "${paymentDate}"`);
  }

  const note = input.note?.trim() || null;

  const result = database.transaction((tx) => {
    const owner = tx
      .select()
      .from(owners)
      .where(and(eq(owners.id, input.ownerId), eq(owners.deleted, 0)))
      .get();

    if (!owner) {
      throw new Error('Owner not found');
    }

    const visitPaid = tx.$with('visit_paid').as(
      tx
        .select({
          visit_id: payments.visit_id,
          paid: sql<number>`COALESCE(SUM(${payments.amount}), 0)`.as('paid'),
        })
        .from(payments)
        .where(eq(payments.deleted, 0))
        .groupBy(payments.visit_id)
    );

    const ownerVisits = tx
      .with(visitPaid)
      .select({
        id: visits.id,
        totalFee: visits.total_fee,
        paid: sql<number>`COALESCE(${visitPaid.paid}, 0)`,
      })
      .from(visits)
      .leftJoin(visitPaid, eq(visitPaid.visit_id, visits.id))
      .where(and(eq(visits.owner_id, input.ownerId), eq(visits.deleted, 0)))
      .orderBy(asc(visits.visit_date), asc(visits.created_at))
      .all();

    const unpaidVisits = ownerVisits
      .map((row) => ({
        id: row.id,
        pending: Number(row.totalFee) - Number(row.paid),
      }))
      .filter((row) => row.pending > 0);

    const totalPending = unpaidVisits.reduce((sum, row) => sum + row.pending, 0);
    if (input.amount > totalPending) {
      throw new Error('Payment amount exceeds pending balance');
    }

    let remainingToApply = input.amount;
    const now = nowEpochMs();
    const paymentsCreated: CollectOwnerPaymentResult['paymentsCreated'] = [];

    for (const unpaid of unpaidVisits) {
      if (remainingToApply <= 0) {
        break;
      }
      const applied = Math.min(remainingToApply, unpaid.pending);
      const paymentId = generateUUID();

      tx.insert(payments)
        .values({
          id: paymentId,
          visit_id: unpaid.id,
          payment_date: paymentDate,
          amount: applied,
          note,
          created_at: now,
          updated_at: now,
          deleted: 0,
          synced_at: null,
        })
        .run();

      paymentsCreated.push({
        paymentId,
        visitId: unpaid.id,
        amount: applied,
      });
      remainingToApply -= applied;
    }

    return {
      ownerId: input.ownerId,
      totalApplied: input.amount,
      pendingAfter: totalPending - input.amount,
      paymentsCreated,
    };
  });

  notifyDbWrite();
  return result;
}

function dedupeRecentStrings(values: Array<string | null | undefined>, limit: number): string[] {
  const seen = new Set<string>();
  const results: string[] = [];

  for (const raw of values) {
    const trimmed = raw?.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    results.push(trimmed);
    if (results.length >= limit) {
      break;
    }
  }

  return results;
}

/**
 * Returns up to `limit` distinct recently entered diseases across non-deleted visits.
 */
export function listRecentDiseases(
  limit = 8,
  database: AppDatabase = getDefaultDb()
): string[] {
  const rows = database
    .select({ disease: visits.disease })
    .from(visits)
    .where(eq(visits.deleted, 0))
    .orderBy(desc(visits.visit_date), desc(visits.created_at))
    .limit(limit * 5)
    .all();

  return dedupeRecentStrings(
    rows.map((row) => row.disease),
    limit
  );
}

/**
 * Returns up to `limit` distinct recently entered villages/locations across active visits and owners.
 */
export function listRecentVillages(
  limit = 8,
  database: AppDatabase = getDefaultDb()
): string[] {
  const visitLocations = database
    .select({ location: visits.location })
    .from(visits)
    .where(eq(visits.deleted, 0))
    .orderBy(desc(visits.visit_date), desc(visits.created_at))
    .limit(limit * 4)
    .all();

  const ownerVillages = database
    .select({ village: owners.village })
    .from(owners)
    .where(eq(owners.deleted, 0))
    .orderBy(desc(owners.updated_at))
    .limit(limit * 4)
    .all();

  return dedupeRecentStrings(
    [
      ...visitLocations.map((row) => row.location),
      ...ownerVillages.map((row) => row.village),
    ],
    limit
  );
}

export interface VisitWithTotals {
  visit: Visit;
  owner: Owner;
  payments: Payment[];
  total: number;
  paid: number;
  pending: number;
}

/**
 * Returns a non-deleted visit along with its owner, active payments, total, paid, and pending.
 * Returns null if the visit does not exist or is soft-deleted.
 */
export function getVisitWithTotals(
  visitId: string,
  database: AppDatabase = getDefaultDb()
): VisitWithTotals | null {
  const row = database
    .select({
      visit: visits,
      owner: owners,
    })
    .from(visits)
    .innerJoin(owners, eq(visits.owner_id, owners.id))
    .where(and(eq(visits.id, visitId), eq(visits.deleted, 0), eq(owners.deleted, 0)))
    .get();

  if (!row) {
    return null;
  }

  const visitPayments = database
    .select()
    .from(payments)
    .where(and(eq(payments.visit_id, visitId), eq(payments.deleted, 0)))
    .orderBy(asc(payments.payment_date), asc(payments.created_at))
    .all();

  const paid = visitPayments.reduce((sum, p) => sum + p.amount, 0);
  const total = row.visit.total_fee;
  const pending = total - paid;

  return {
    visit: row.visit,
    owner: row.owner,
    payments: visitPayments,
    total,
    paid,
    pending,
  };
}

export interface OwnerPendingSummary {
  ownerId: string;
  name: string;
  mobile: string;
  village: string | null;
  totalPending: number;
  pendingVisitCount: number;
}

/**
 * Lists owners with total pending > 0 across their non-deleted visits, sorted highest pending first.
 */
export function listPendingByOwner(
  database: AppDatabase = getDefaultDb()
): OwnerPendingSummary[] {
  const visitPaid = database.$with('visit_paid').as(
    database
      .select({
        visit_id: payments.visit_id,
        paid: sql<number>`COALESCE(SUM(${payments.amount}), 0)`.as('paid'),
      })
      .from(payments)
      .where(eq(payments.deleted, 0))
      .groupBy(payments.visit_id)
  );

  const pendingPerVisitExpr = sql<number>`(${visits.total_fee} - COALESCE(${visitPaid.paid}, 0))`;
  const totalPendingExpr = sql<number>`COALESCE(SUM(${pendingPerVisitExpr}), 0)`;
  const pendingVisitCountExpr = sql<number>`COALESCE(SUM(CASE WHEN ${pendingPerVisitExpr} > 0 THEN 1 ELSE 0 END), 0)`;

  const rows = database
    .with(visitPaid)
    .select({
      ownerId: owners.id,
      name: owners.name,
      mobile: owners.mobile,
      village: owners.village,
      totalPending: totalPendingExpr,
      pendingVisitCount: pendingVisitCountExpr,
    })
    .from(owners)
    .innerJoin(visits, and(eq(visits.owner_id, owners.id), eq(visits.deleted, 0)))
    .leftJoin(visitPaid, eq(visitPaid.visit_id, visits.id))
    .where(eq(owners.deleted, 0))
    .groupBy(owners.id)
    .having(sql`${totalPendingExpr} > 0`)
    .orderBy(desc(totalPendingExpr), asc(owners.name))
    .all();

  return rows.map((row) => ({
    ownerId: row.ownerId,
    name: row.name,
    mobile: row.mobile,
    village: row.village,
    totalPending: Number(row.totalPending),
    pendingVisitCount: Number(row.pendingVisitCount),
  }));
}

export interface ReportSummary {
  from: string;
  to: string;
  billed: number;
  collected: number;
  pending: number;
  visitCount: number;
}

/**
 * Computes report totals for [from, to] (inclusive YYYY-MM-DD):
 * - billed: sum of total_fee for non-deleted visits with visit_date in range
 * - collected: sum of amount for non-deleted payments (on non-deleted visits) with payment_date in range
 * - pending: overall pending across all non-deleted visits as of today
 */
export function getReport(
  from: string,
  to: string,
  database: AppDatabase = getDefaultDb()
): ReportSummary {
  if (!isValidDateString(from) || !isValidDateString(to)) {
    throw new Error('Invalid report date range');
  }
  if (from > to) {
    throw new Error('Report start date must not be after end date');
  }

  const billedRow = database
    .select({
      visitCount: sql<number>`COUNT(*)`,
      billed: sql<number>`COALESCE(SUM(${visits.total_fee}), 0)`,
    })
    .from(visits)
    .where(and(eq(visits.deleted, 0), gte(visits.visit_date, from), lte(visits.visit_date, to)))
    .get();

  const collectedRow = database
    .select({
      collected: sql<number>`COALESCE(SUM(${payments.amount}), 0)`,
    })
    .from(payments)
    .innerJoin(visits, eq(payments.visit_id, visits.id))
    .where(
      and(
        eq(payments.deleted, 0),
        eq(visits.deleted, 0),
        gte(payments.payment_date, from),
        lte(payments.payment_date, to)
      )
    )
    .get();

  const allBilledRow = database
    .select({
      totalBilled: sql<number>`COALESCE(SUM(${visits.total_fee}), 0)`,
    })
    .from(visits)
    .where(eq(visits.deleted, 0))
    .get();

  const allPaidRow = database
    .select({
      totalPaid: sql<number>`COALESCE(SUM(${payments.amount}), 0)`,
    })
    .from(payments)
    .innerJoin(visits, eq(payments.visit_id, visits.id))
    .where(and(eq(payments.deleted, 0), eq(visits.deleted, 0)))
    .get();

  const totalBilledAll = Number(allBilledRow?.totalBilled ?? 0);
  const totalPaidAll = Number(allPaidRow?.totalPaid ?? 0);

  return {
    from,
    to,
    billed: Number(billedRow?.billed ?? 0),
    collected: Number(collectedRow?.collected ?? 0),
    pending: totalBilledAll - totalPaidAll,
    visitCount: Number(billedRow?.visitCount ?? 0),
  };
}

export interface VisitSearchRow {
  visitId: string;
  ownerId: string;
  ownerName: string;
  ownerMobile: string;
  ownerVillage: string | null;
  visitDate: string;
  location: string | null;
  animalType: string | null;
  animalCount: number;
  disease: string;
  treatment: string | null;
  totalFee: number;
  paid: number;
  pending: number;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[!%_]/g, (ch) => `!${ch}`);
}

/**
 * Searches active (non-deleted) owners by name or mobile digits for autocomplete.
 * If query is blank, returns up to `limit` most recently updated active owners.
 */
export function searchOwners(
  query: string,
  limit = 8,
  database: AppDatabase = getDefaultDb()
): Owner[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return database
      .select()
      .from(owners)
      .where(eq(owners.deleted, 0))
      .orderBy(desc(owners.updated_at), asc(owners.name))
      .limit(limit)
      .all();
  }

  const namePattern = `%${escapeLikePattern(trimmed)}%`;
  const mobileDigits = trimmed.replace(/[\s\-()]/g, '').replace(/^\+91/, '');
  const mobilePattern = mobileDigits ? `%${escapeLikePattern(mobileDigits)}%` : namePattern;

  return database
    .select()
    .from(owners)
    .where(
      and(
        eq(owners.deleted, 0),
        or(
          sql`${owners.name} LIKE ${namePattern} ESCAPE '!'`,
          sql`${owners.mobile} LIKE ${mobilePattern} ESCAPE '!'`
        )
      )
    )
    .orderBy(desc(owners.updated_at), asc(owners.name))
    .limit(limit)
    .all();
}

function queryVisitSummaries(
  database: AppDatabase,
  extraWhere?: SQL,
  limit?: number
): VisitSearchRow[] {
  const visitPaid = database.$with('visit_paid').as(
    database
      .select({
        visit_id: payments.visit_id,
        paid: sql<number>`COALESCE(SUM(${payments.amount}), 0)`.as('paid'),
      })
      .from(payments)
      .where(eq(payments.deleted, 0))
      .groupBy(payments.visit_id)
  );

  const paidExpr = sql<number>`COALESCE(${visitPaid.paid}, 0)`;
  const whereClause = extraWhere
    ? and(eq(visits.deleted, 0), eq(owners.deleted, 0), extraWhere)
    : and(eq(visits.deleted, 0), eq(owners.deleted, 0));

  const baseQuery = database
    .with(visitPaid)
    .select({
      visitId: visits.id,
      ownerId: owners.id,
      ownerName: owners.name,
      ownerMobile: owners.mobile,
      ownerVillage: owners.village,
      visitDate: visits.visit_date,
      location: visits.location,
      animalType: visits.animal_type,
      animalCount: visits.animal_count,
      disease: visits.disease,
      treatment: visits.treatment,
      totalFee: visits.total_fee,
      paid: paidExpr,
    })
    .from(visits)
    .innerJoin(owners, eq(visits.owner_id, owners.id))
    .leftJoin(visitPaid, eq(visitPaid.visit_id, visits.id))
    .where(whereClause)
    .orderBy(desc(visits.visit_date), desc(visits.created_at));

  const rows = limit !== undefined ? baseQuery.limit(limit).all() : baseQuery.all();

  return rows.map((row) => {
    const paid = Number(row.paid);
    return {
      ...row,
      paid,
      pending: row.totalFee - paid,
    };
  });
}

export interface CreateOwnerInput {
  name: string;
  mobile: string;
  village?: string | null;
  livestockCount?: number;
}

export interface UpdateOwnerInput {
  ownerId: string;
  name: string;
  mobile: string;
  village?: string | null;
  livestockCount: number;
}

export interface OwnerDirectoryRow {
  ownerId: string;
  name: string;
  mobile: string;
  village: string | null;
  livestockCount: number;
  totalVisits: number;
  totalBilled: number;
  totalPaid: number;
  totalPending: number;
  updatedAt: number;
}

/**
 * Returns an active (non-deleted) owner by id, or null if missing/deleted.
 */
export function getOwnerById(
  ownerId: string,
  database: AppDatabase = getDefaultDb()
): Owner | null {
  return (
    database
      .select()
      .from(owners)
      .where(and(eq(owners.id, ownerId), eq(owners.deleted, 0)))
      .get() ?? null
  );
}

/**
 * Creates a new owner profile with normalized 10-digit mobile and integer livestock count.
 * Rejects duplicate mobile numbers among active owners.
 */
export function createOwner(
  input: CreateOwnerInput,
  database: AppDatabase = getDefaultDb()
): Owner {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Owner name is required');
  }
  const normalizedMobile = normalizeMobile(input.mobile);
  const village = input.village?.trim() || null;
  const livestockCount = input.livestockCount ?? 0;
  assertNonNegativeInteger(livestockCount, 'Total livestock');

  const created = database.transaction((tx) => {
    const duplicate = tx
      .select({ id: owners.id })
      .from(owners)
      .where(and(eq(owners.mobile, normalizedMobile), eq(owners.deleted, 0)))
      .get();

    if (duplicate) {
      throw new Error('An owner with this mobile number already exists');
    }

    const now = nowEpochMs();
    const id = generateUUID();
    const record: Owner = {
      id,
      name,
      mobile: normalizedMobile,
      village,
      livestock_count: livestockCount,
      created_at: now,
      updated_at: now,
      deleted: 0,
      synced_at: null,
    };

    tx.insert(owners).values(record).run();
    return record;
  });

  notifyDbWrite();
  return created;
}

/**
 * Updates an active owner profile (name, mobile, village, livestock_count) and bumps updated_at.
 * Rejects duplicate mobile numbers used by another active owner.
 */
export function updateOwner(
  input: UpdateOwnerInput,
  database: AppDatabase = getDefaultDb()
): Owner {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Owner name is required');
  }
  const normalizedMobile = normalizeMobile(input.mobile);
  const village = input.village?.trim() || null;
  assertNonNegativeInteger(input.livestockCount, 'Total livestock');

  const updated = database.transaction((tx) => {
    const existing = tx
      .select()
      .from(owners)
      .where(and(eq(owners.id, input.ownerId), eq(owners.deleted, 0)))
      .get();

    if (!existing) {
      throw new Error('Owner not found');
    }

    const duplicate = tx
      .select({ id: owners.id })
      .from(owners)
      .where(
        and(
          eq(owners.mobile, normalizedMobile),
          eq(owners.deleted, 0),
          ne(owners.id, input.ownerId)
        )
      )
      .get();

    if (duplicate) {
      throw new Error('Another owner already uses this mobile number');
    }

    const now = Math.max(nowEpochMs(), existing.updated_at + 1, (existing.synced_at ?? 0) + 1);
    tx.update(owners)
      .set({
        name,
        mobile: normalizedMobile,
        village,
        livestock_count: input.livestockCount,
        updated_at: now,
      })
      .where(and(eq(owners.id, input.ownerId), eq(owners.deleted, 0)))
      .run();

    return {
      ...existing,
      name,
      mobile: normalizedMobile,
      village,
      livestock_count: input.livestockCount,
      updated_at: now,
    };
  });

  notifyDbWrite();
  return updated;
}

/**
 * Lists all active owners (including owners with 0 visits) filtered optionally by
 * name, mobile, or village, along with computed visit and money totals.
 */
export function listOwners(
  query = '',
  database: AppDatabase = getDefaultDb()
): OwnerDirectoryRow[] {
  const visitPaid = database.$with('visit_paid').as(
    database
      .select({
        visit_id: payments.visit_id,
        paid: sql<number>`COALESCE(SUM(${payments.amount}), 0)`.as('paid'),
      })
      .from(payments)
      .where(eq(payments.deleted, 0))
      .groupBy(payments.visit_id)
  );

  const ownerTotals = database.$with('owner_totals').as(
    database
      .select({
        owner_id: visits.owner_id,
        visit_count: sql<number>`COUNT(${visits.id})`.as('visit_count'),
        total_billed: sql<number>`COALESCE(SUM(${visits.total_fee}), 0)`.as('total_billed'),
        total_paid: sql<number>`COALESCE(SUM(COALESCE(${visitPaid.paid}, 0)), 0)`.as('total_paid'),
      })
      .from(visits)
      .leftJoin(visitPaid, eq(visitPaid.visit_id, visits.id))
      .where(eq(visits.deleted, 0))
      .groupBy(visits.owner_id)
  );

  const trimmed = query.trim();
  const mobileDigits = trimmed.replace(/[\s\-()]/g, '').replace(/^\+91/, '');
  const whereClause = trimmed
    ? and(
        eq(owners.deleted, 0),
        or(
          sql`${owners.name} LIKE ${`%${escapeLikePattern(trimmed)}%`} ESCAPE '!'`,
          sql`${owners.mobile} LIKE ${`%${escapeLikePattern(mobileDigits || trimmed)}%`} ESCAPE '!'`,
          sql`COALESCE(${owners.village}, '') LIKE ${`%${escapeLikePattern(trimmed)}%`} ESCAPE '!'`
        )
      )
    : eq(owners.deleted, 0);

  const rows = database
    .with(visitPaid, ownerTotals)
    .select({
      ownerId: owners.id,
      name: owners.name,
      mobile: owners.mobile,
      village: owners.village,
      livestockCount: owners.livestock_count,
      totalVisits: sql<number>`COALESCE(${ownerTotals.visit_count}, 0)`,
      totalBilled: sql<number>`COALESCE(${ownerTotals.total_billed}, 0)`,
      totalPaid: sql<number>`COALESCE(${ownerTotals.total_paid}, 0)`,
      updatedAt: owners.updated_at,
    })
    .from(owners)
    .leftJoin(ownerTotals, eq(ownerTotals.owner_id, owners.id))
    .where(whereClause)
    .orderBy(desc(owners.updated_at), asc(owners.name))
    .all();

  return rows.map((row) => {
    const totalBilled = Number(row.totalBilled);
    const totalPaid = Number(row.totalPaid);
    return {
      ownerId: row.ownerId,
      name: row.name,
      mobile: row.mobile,
      village: row.village,
      livestockCount: Number(row.livestockCount),
      totalVisits: Number(row.totalVisits),
      totalBilled,
      totalPaid,
      totalPending: totalBilled - totalPaid,
      updatedAt: Number(row.updatedAt),
    };
  });
}

export interface OwnerLedger {
  owner: Owner;
  visits: VisitSearchRow[];
  totalVisits: number;
  totalLivestock: number;
  totalBilled: number;
  totalPaid: number;
  totalPending: number;
}

/**
 * Returns an active owner's details, all of their non-deleted visits with totals,
 * and aggregate visit/livestock/billed/paid/pending totals in integer rupees.
 */
export function getOwnerLedger(
  ownerId: string,
  database: AppDatabase = getDefaultDb()
): OwnerLedger | null {
  const owner = database
    .select()
    .from(owners)
    .where(and(eq(owners.id, ownerId), eq(owners.deleted, 0)))
    .get();

  if (!owner) {
    return null;
  }

  const ownerVisits = queryVisitSummaries(database, eq(visits.owner_id, ownerId));
  let totalBilled = 0;
  let totalPaid = 0;
  let totalPending = 0;

  for (const visit of ownerVisits) {
    totalBilled += visit.totalFee;
    totalPaid += visit.paid;
    totalPending += visit.pending;
  }

  return {
    owner,
    visits: ownerVisits,
    totalVisits: ownerVisits.length,
    totalLivestock: owner.livestock_count,
    totalBilled,
    totalPaid,
    totalPending,
  };
}

/**
 * Lists recent non-deleted visits ordered newest first, with computed paid/pending totals.
 */
export function listRecentVisits(
  limit = 15,
  database: AppDatabase = getDefaultDb()
): VisitSearchRow[] {
  return queryVisitSummaries(database, undefined, limit);
}

/**
 * Lists all non-deleted visits whose visit_date falls within [from, to] (inclusive YYYY-MM-DD),
 * ordered newest first, with computed paid and pending totals.
 */
export function listVisitsInRange(
  from: string,
  to: string,
  database: AppDatabase = getDefaultDb()
): VisitSearchRow[] {
  if (!isValidDateString(from) || !isValidDateString(to)) {
    throw new Error('Invalid report date range');
  }
  if (from > to) {
    throw new Error('Report start date must not be after end date');
  }
  return queryVisitSummaries(
    database,
    and(gte(visits.visit_date, from), lte(visits.visit_date, to))
  );
}

/**
 * Searches non-deleted visits across owner name, mobile, village, visit location, and disease.
 * Returns an empty array when the search text is blank.
 */
export function searchVisits(
  text: string,
  database: AppDatabase = getDefaultDb()
): VisitSearchRow[] {
  const trimmed = text.trim();
  if (!trimmed) {
    return [];
  }

  const pattern = `%${escapeLikePattern(trimmed)}%`;
  const searchFilter = or(
    sql`${owners.name} LIKE ${pattern} ESCAPE '!'`,
    sql`${owners.mobile} LIKE ${pattern} ESCAPE '!'`,
    sql`COALESCE(${owners.village}, '') LIKE ${pattern} ESCAPE '!'`,
    sql`COALESCE(${visits.location}, '') LIKE ${pattern} ESCAPE '!'`,
    sql`${visits.disease} LIKE ${pattern} ESCAPE '!'`
  );

  return queryVisitSummaries(database, searchFilter);
}

export interface UpdateVisitInput {
  visitId: string;
  ownerName: string;
  mobile: string;
  village?: string | null;
  visitDate: string;
  location?: string | null;
  animalType?: string | null;
  animalCount: number;
  disease: string;
  treatment?: string | null;
  totalFee: number;
}

/**
 * Updates an existing non-deleted visit in one transaction and updates updated_at.
 * Rejects reducing totalFee below already-received active payments.
 */
export function updateVisit(
  input: UpdateVisitInput,
  database: AppDatabase = getDefaultDb()
): void {
  const ownerName = input.ownerName.trim();
  if (!ownerName) {
    throw new Error('Owner name is required');
  }
  const disease = input.disease.trim();
  if (!disease) {
    throw new Error('Disease is required');
  }
  const normalizedMobile = normalizeMobile(input.mobile);
  if (!isValidDateString(input.visitDate)) {
    throw new Error(`Invalid visit date: "${input.visitDate}"`);
  }
  assertPositiveInteger(input.animalCount, 'Animal count');
  assertNonNegativeInteger(input.totalFee, 'Total fee');

  const village = input.village?.trim() || null;
  const location = input.location?.trim() || null;
  const animalType = input.animalType?.trim() || null;
  const treatment = input.treatment?.trim() || null;

  database.transaction((tx) => {
    const existing = tx
      .select()
      .from(visits)
      .where(and(eq(visits.id, input.visitId), eq(visits.deleted, 0)))
      .get();

    if (!existing) {
      throw new Error('Visit not found');
    }

    const paidRow = tx
      .select({
        paid: sql<number>`COALESCE(SUM(${payments.amount}), 0)`,
      })
      .from(payments)
      .where(and(eq(payments.visit_id, input.visitId), eq(payments.deleted, 0)))
      .get();

    const alreadyPaid = Number(paidRow?.paid ?? 0);
    if (input.totalFee < alreadyPaid) {
      throw new Error('Total fee cannot be less than already received amount');
    }

    const now = Math.max(nowEpochMs(), existing.updated_at + 1, (existing.synced_at ?? 0) + 1);
    const ownerId = findOrCreateActiveOwner(tx, {
      ownerName,
      mobile: normalizedMobile,
      village,
      now,
    });

    tx.update(visits)
      .set({
        owner_id: ownerId,
        visit_date: input.visitDate,
        location,
        animal_type: animalType,
        animal_count: input.animalCount,
        disease,
        treatment,
        total_fee: input.totalFee,
        updated_at: now,
      })
      .where(and(eq(visits.id, input.visitId), eq(visits.deleted, 0)))
      .run();
  });

  notifyDbWrite();
}

/**
 * Soft-deletes a visit (deleted = 1) and all of its active child payments in one transaction,
 * updating updated_at on every modified row.
 */
export function softDeleteVisit(
  visitId: string,
  database: AppDatabase = getDefaultDb()
): boolean {
  const deleted = database.transaction((tx) => {
    const existing = tx
      .select({
        id: visits.id,
        updated_at: visits.updated_at,
        synced_at: visits.synced_at,
      })
      .from(visits)
      .where(and(eq(visits.id, visitId), eq(visits.deleted, 0)))
      .get();

    if (!existing) {
      return false;
    }

    const activePayments = tx
      .select({
        updated_at: payments.updated_at,
        synced_at: payments.synced_at,
      })
      .from(payments)
      .where(and(eq(payments.visit_id, visitId), eq(payments.deleted, 0)))
      .all();

    const maxChildTs = activePayments.reduce(
      (max, p) => Math.max(max, p.updated_at, p.synced_at ?? 0),
      0
    );
    const now = Math.max(
      nowEpochMs(),
      existing.updated_at + 1,
      (existing.synced_at ?? 0) + 1,
      maxChildTs + 1
    );
    tx.update(visits)
      .set({ deleted: 1, updated_at: now })
      .where(and(eq(visits.id, visitId), eq(visits.deleted, 0)))
      .run();

    tx.update(payments)
      .set({ deleted: 1, updated_at: now })
      .where(and(eq(payments.visit_id, visitId), eq(payments.deleted, 0)))
      .run();

    return true;
  });

  if (deleted) {
    notifyDbWrite();
  }
  return deleted;
}

/**
 * Soft-deletes a single payment (deleted = 1) and sets updated_at.
 */
export function softDeletePayment(
  paymentId: string,
  database: AppDatabase = getDefaultDb()
): boolean {
  const deleted = database.transaction((tx) => {
    const existing = tx
      .select({
        id: payments.id,
        updated_at: payments.updated_at,
        synced_at: payments.synced_at,
      })
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.deleted, 0)))
      .get();

    if (!existing) {
      return false;
    }

    const now = Math.max(nowEpochMs(), existing.updated_at + 1, (existing.synced_at ?? 0) + 1);
    tx.update(payments)
      .set({ deleted: 1, updated_at: now })
      .where(and(eq(payments.id, paymentId), eq(payments.deleted, 0)))
      .run();

    return true;
  });

  if (deleted) {
    notifyDbWrite();
  }
  return deleted;
}

/**
 * Returns true if any row (active or soft-deleted) exists in owners, visits, or payments.
 */
export function hasLocalData(database: AppDatabase = getDefaultDb()): boolean {
  const anyOwner = database.select({ id: owners.id }).from(owners).limit(1).get();
  if (anyOwner) {
    return true;
  }
  const anyVisit = database.select({ id: visits.id }).from(visits).limit(1).get();
  if (anyVisit) {
    return true;
  }
  const anyPayment = database.select({ id: payments.id }).from(payments).limit(1).get();
  return Boolean(anyPayment);
}

export type SyncTableName = 'owners' | 'visits' | 'payments';

export interface PendingSyncRows {
  owners: Owner[];
  visits: Visit[];
  payments: Payment[];
}

function needsUploadCondition(table: typeof owners | typeof visits | typeof payments): SQL {
  return or(isNull(table.synced_at), sql`${table.updated_at} > ${table.synced_at}`)!;
}

/**
 * Returns the total number of local rows (across owners, visits, payments)
 * that have never been synced or were modified after their last sync.
 */
export function getPendingSyncCount(database: AppDatabase = getDefaultDb()): number {
  const ownerCount = Number(
    database
      .select({ count: sql<number>`COUNT(*)` })
      .from(owners)
      .where(needsUploadCondition(owners))
      .get()?.count ?? 0
  );
  const visitCount = Number(
    database
      .select({ count: sql<number>`COUNT(*)` })
      .from(visits)
      .where(needsUploadCondition(visits))
      .get()?.count ?? 0
  );
  const paymentCount = Number(
    database
      .select({ count: sql<number>`COUNT(*)` })
      .from(payments)
      .where(needsUploadCondition(payments))
      .get()?.count ?? 0
  );

  return ownerCount + visitCount + paymentCount;
}

/**
 * Fetches all rows needing upload (synced_at IS NULL OR updated_at > synced_at),
 * including soft-deleted rows, up to cutoffMs.
 */
export function getPendingSyncRows(
  cutoffMs: number,
  database: AppDatabase = getDefaultDb()
): PendingSyncRows {
  return {
    owners: database
      .select()
      .from(owners)
      .where(and(needsUploadCondition(owners), lte(owners.updated_at, cutoffMs)))
      .orderBy(asc(owners.updated_at))
      .all(),
    visits: database
      .select()
      .from(visits)
      .where(and(needsUploadCondition(visits), lte(visits.updated_at, cutoffMs)))
      .orderBy(asc(visits.updated_at))
      .all(),
    payments: database
      .select()
      .from(payments)
      .where(and(needsUploadCondition(payments), lte(payments.updated_at, cutoffMs)))
      .orderBy(asc(payments.updated_at))
      .all(),
  };
}

/**
 * Marks successfully uploaded rows with synced_at = syncedAt, guarded by updated_at <= cutoffMs
 * so edits made while the network call was in flight still re-sync on the next pass.
 */
export function markRowsSynced(
  tableName: SyncTableName,
  ids: string[],
  syncedAt: number,
  cutoffMs: number,
  database: AppDatabase = getDefaultDb()
): void {
  if (ids.length === 0) {
    return;
  }

  const tableMap = {
    owners,
    visits,
    payments,
  } as const;

  const table = tableMap[tableName];
  database
    .update(table)
    .set({ synced_at: syncedAt })
    .where(and(inArray(table.id, ids), lte(table.updated_at, cutoffMs)))
    .run();
}

export interface RestoreBackupPayload {
  owners: Owner[];
  visits: Visit[];
  payments: Payment[];
  syncedAt: number;
}

export interface RestoreBackupResult {
  restored: boolean;
  reason?: 'local-not-empty';
  counts: {
    owners: number;
    visits: number;
    payments: number;
  };
}

function insertInChunks<T extends Record<string, unknown>>(
  tx: DbTx,
  table: typeof owners | typeof visits | typeof payments,
  rows: T[],
  chunkSize = 50
): void {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    tx.insert(table)
      .values(chunk as never[])
      .run();
  }
}

/**
 * Restores downloaded cloud rows into an empty local SQLite database inside one transaction.
 * Refuses to overwrite if the local database already contains any data.
 */
export function restoreBackupData(
  payload: RestoreBackupPayload,
  database: AppDatabase = getDefaultDb()
): RestoreBackupResult {
  const result = database.transaction((tx) => {
    if (hasLocalData(tx as unknown as AppDatabase)) {
      return {
        restored: false,
        reason: 'local-not-empty' as const,
        counts: { owners: 0, visits: 0, payments: 0 },
      };
    }

    const syncedOwners: Owner[] = payload.owners.map((row) => ({
      ...row,
      synced_at: Math.max(payload.syncedAt, row.updated_at),
    }));
    const syncedVisits: Visit[] = payload.visits.map((row) => ({
      ...row,
      synced_at: Math.max(payload.syncedAt, row.updated_at),
    }));
    const syncedPayments: Payment[] = payload.payments.map((row) => ({
      ...row,
      synced_at: Math.max(payload.syncedAt, row.updated_at),
    }));

    insertInChunks(tx, owners, syncedOwners);
    insertInChunks(tx, visits, syncedVisits);
    insertInChunks(tx, payments, syncedPayments);

    return {
      restored: true,
      counts: {
        owners: syncedOwners.length,
        visits: syncedVisits.length,
        payments: syncedPayments.length,
      },
    };
  });

  if (result.restored) {
    notifyDbWrite();
  }
  return result;
}

/**
 * Deletes all local rows (payments -> visits -> owners) inside one transaction.
 * Refuses to run if any row still needs upload (synced_at IS NULL OR updated_at > synced_at).
 */
export function clearLocalData(database: AppDatabase = getDefaultDb()): void {
  database.transaction((tx) => {
    const unsynced = getPendingSyncCount(tx as unknown as AppDatabase);
    if (unsynced > 0) {
      throw new Error('Cannot clear local data while entries are waiting to back up');
    }

    tx.delete(payments).run();
    tx.delete(visits).run();
    tx.delete(owners).run();
  });

  notifyDbWrite();
}
