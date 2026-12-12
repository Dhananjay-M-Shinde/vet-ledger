import type { SupabaseClient } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import {
  getPendingSyncCount,
  getPendingSyncRows,
  hasLocalData,
  markRowsSynced,
  restoreBackupData,
  type AppDatabase,
  type SyncTableName,
} from '../db/queries';
import type { Owner, Payment, Visit } from '../db/schema';
import { nowEpochMs } from './dates';
import { getSupabase } from './supabase';

const LAST_BACKUP_KEY = 'vet_ledger_last_backup_at';
const DEFAULT_BATCH_SIZE = 200;
const BASE_BACKOFF_MS = 2000;
const MAX_BACKOFF_MS = 60000;

export interface PushBackupResult {
  status: 'synced' | 'noop' | 'skipped' | 'error';
  uploadedCount: number;
  remainingCount: number;
  lastBackupAt?: number;
  error?: string;
}

export interface PushBackupOptions {
  supabase?: SupabaseClient | null;
  database?: AppDatabase;
  now?: () => number;
  batchSize?: number;
  persistLastBackup?: boolean;
}

export function computeBackoffMs(failureAttempt: number): number {
  if (failureAttempt <= 1) {
    return BASE_BACKOFF_MS;
  }
  const exponent = Math.min(failureAttempt - 1, 10);
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, exponent));
}

export async function getLastBackupAt(): Promise<number | null> {
  const raw = await Storage.getItemAsync(LAST_BACKUP_KEY);
  if (!raw) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function setLastBackupAt(timestampMs: number): Promise<void> {
  await Storage.setItemAsync(LAST_BACKUP_KEY, String(timestampMs));
}

export async function clearLastBackupAt(): Promise<void> {
  await Storage.removeItemAsync(LAST_BACKUP_KEY);
}

interface SyncableRow {
  id: string;
  updated_at: number;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function uploadTableInBatches<T extends SyncableRow>(
  supabase: SupabaseClient,
  tableName: SyncTableName,
  rows: T[],
  cutoffMs: number,
  nowFn: () => number,
  batchSize: number,
  database?: AppDatabase
): Promise<number> {
  if (rows.length === 0) {
    return 0;
  }

  let uploaded = 0;
  const batches = chunkArray(rows, batchSize);

  for (const batch of batches) {
    const ids = batch.map((row) => row.id);

    // Fetch existing cloud updated_at values so we never overwrite a newer cloud row.
    const { data: existingCloud, error: selectError } = await supabase
      .from(tableName)
      .select('id, updated_at')
      .in('id', ids);

    if (selectError) {
      throw new Error(`${tableName} lookup failed: ${selectError.message}`);
    }

    const cloudUpdatedById = new Map<string, number>();
    for (const item of (existingCloud ?? []) as Array<{ id: string; updated_at: number | string }>) {
      cloudUpdatedById.set(item.id, Number(item.updated_at));
    }

    const syncTime = nowFn();
    const rowsToUpsert = batch
      .filter((row) => {
        const cloudUpdatedAt = cloudUpdatedById.get(row.id);
        return cloudUpdatedAt === undefined || row.updated_at > cloudUpdatedAt;
      })
      .map((row) => ({
        ...row,
        synced_at: syncTime,
      }));

    if (rowsToUpsert.length > 0) {
      const { error: upsertError } = await supabase
        .from(tableName)
        .upsert(rowsToUpsert, { onConflict: 'id' });

      if (upsertError) {
        throw new Error(`${tableName} upsert failed: ${upsertError.message}`);
      }
      uploaded += rowsToUpsert.length;
    }

    // Mark both uploaded rows and rows where cloud already had >= updated_at as synced.
    markRowsSynced(tableName, ids, syncTime, cutoffMs, database);
  }

  return uploaded;
}

let inFlightPush: Promise<PushBackupResult> | null = null;

/**
 * Pushes all local rows where synced_at IS NULL OR updated_at > synced_at
 * in foreign-key order: owners -> visits -> payments.
 */
export async function pushBackup(options: PushBackupOptions = {}): Promise<PushBackupResult> {
  const run = async (): Promise<PushBackupResult> => {
    const supabase = options.supabase !== undefined ? options.supabase : getSupabase();
    const database = options.database;
    const nowFn = options.now ?? nowEpochMs;
    const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
    const persistLastBackup = options.persistLastBackup ?? true;

    if (!supabase) {
      return {
        status: 'skipped',
        uploadedCount: 0,
        remainingCount: getPendingSyncCount(database),
      };
    }

    // Check active auth session cleanly without throwing when offline/signed out.
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session?.user) {
      return {
        status: 'skipped',
        uploadedCount: 0,
        remainingCount: getPendingSyncCount(database),
      };
    }

    const cutoffMs = nowFn();
    const pending = getPendingSyncRows(cutoffMs, database);
    const totalPending =
      pending.owners.length + pending.visits.length + pending.payments.length;

    if (totalPending === 0) {
      return {
        status: 'noop',
        uploadedCount: 0,
        remainingCount: getPendingSyncCount(database),
      };
    }

    try {
      let uploadedCount = 0;

      // Upload order strictly obeys foreign keys: owners -> visits -> payments.
      uploadedCount += await uploadTableInBatches(
        supabase,
        'owners',
        pending.owners,
        cutoffMs,
        nowFn,
        batchSize,
        database
      );
      uploadedCount += await uploadTableInBatches(
        supabase,
        'visits',
        pending.visits,
        cutoffMs,
        nowFn,
        batchSize,
        database
      );
      uploadedCount += await uploadTableInBatches(
        supabase,
        'payments',
        pending.payments,
        cutoffMs,
        nowFn,
        batchSize,
        database
      );

      const completedAt = nowFn();
      if (persistLastBackup) {
        await setLastBackupAt(completedAt);
      }

      return {
        status: 'synced',
        uploadedCount,
        remainingCount: getPendingSyncCount(database),
        lastBackupAt: completedAt,
      };
    } catch (err) {
      return {
        status: 'error',
        uploadedCount: 0,
        remainingCount: getPendingSyncCount(database),
        error: err instanceof Error ? err.message : 'Backup failed',
      };
    }
  };

  // Coalesce concurrent triggers only for the default app database singleton.
  if (options.database === undefined && options.supabase === undefined) {
    if (inFlightPush) {
      return inFlightPush;
    }
    inFlightPush = run().finally(() => {
      inFlightPush = null;
    });
    return inFlightPush;
  }

  return run();
}

export type RestoreStage = 'checking' | 'owners' | 'visits' | 'payments' | 'saving' | 'done';

export interface RestoreProgress {
  stage: RestoreStage;
  message: string;
  counts: {
    owners: number;
    visits: number;
    payments: number;
  };
}

export interface PullRestoreResult {
  status: 'restored' | 'empty-cloud' | 'skipped-non-empty' | 'skipped' | 'error';
  counts: {
    owners: number;
    visits: number;
    payments: number;
  };
  lastBackupAt?: number;
  error?: string;
}

export interface PullRestoreOptions {
  supabase?: SupabaseClient | null;
  database?: AppDatabase;
  now?: () => number;
  pageSize?: number;
  persistLastBackup?: boolean;
  onProgress?: (progress: RestoreProgress) => void;
}

function mapCloudOwner(row: Record<string, any>): Owner {
  return {
    id: String(row.id),
    name: String(row.name),
    mobile: String(row.mobile),
    village: row.village ?? null,
    livestock_count: Number(row.livestock_count ?? 0),
    created_at: Number(row.created_at),
    updated_at: Number(row.updated_at),
    deleted: Number(row.deleted ?? 0),
    synced_at: row.synced_at === null || row.synced_at === undefined ? null : Number(row.synced_at),
  };
}

function mapCloudVisit(row: Record<string, any>): Visit {
  return {
    id: String(row.id),
    owner_id: String(row.owner_id),
    visit_date: String(row.visit_date),
    location: row.location ?? null,
    animal_type: row.animal_type ?? null,
    animal_count: Number(row.animal_count ?? 1),
    disease: String(row.disease),
    treatment: row.treatment ?? null,
    total_fee: Number(row.total_fee),
    created_at: Number(row.created_at),
    updated_at: Number(row.updated_at),
    deleted: Number(row.deleted ?? 0),
    synced_at: row.synced_at === null || row.synced_at === undefined ? null : Number(row.synced_at),
  };
}

function mapCloudPayment(row: Record<string, any>): Payment {
  return {
    id: String(row.id),
    visit_id: String(row.visit_id),
    payment_date: String(row.payment_date),
    amount: Number(row.amount),
    note: row.note ?? null,
    created_at: Number(row.created_at),
    updated_at: Number(row.updated_at),
    deleted: Number(row.deleted ?? 0),
    synced_at: row.synced_at === null || row.synced_at === undefined ? null : Number(row.synced_at),
  };
}

async function fetchAllFromTable<T>(
  supabase: SupabaseClient,
  tableName: SyncTableName,
  mapper: (row: Record<string, any>) => T,
  pageSize: number
): Promise<T[]> {
  const results: T[] = [];
  let from = 0;

  while (true) {
    const to = from + pageSize - 1;
    const { data, error } = await supabase
      .from(tableName)
      .select('*')
      .order('updated_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);

    if (error) {
      throw new Error(`${tableName} restore download failed: ${error.message}`);
    }

    const batch = (data ?? []) as Array<Record<string, any>>;
    for (const row of batch) {
      results.push(mapper(row));
    }

    if (batch.length < pageSize) {
      break;
    }
    from += pageSize;
  }

  return results;
}

/**
 * Restores all cloud rows (including soft-deleted rows) for the signed-in vet
 * ONLY when the local SQLite database is empty. Never overwrites a non-empty local DB.
 */
export async function pullRestore(options: PullRestoreOptions = {}): Promise<PullRestoreResult> {
  const supabase = options.supabase !== undefined ? options.supabase : getSupabase();
  const database = options.database;
  const nowFn = options.now ?? nowEpochMs;
  const pageSize = options.pageSize ?? 500;
  const persistLastBackup = options.persistLastBackup ?? true;
  const emit = options.onProgress;

  const zeroCounts = { owners: 0, visits: 0, payments: 0 };

  if (!supabase) {
    return { status: 'skipped', counts: zeroCounts };
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session?.user) {
    return { status: 'skipped', counts: zeroCounts };
  }

  emit?.({
    stage: 'checking',
    message: 'Checking local database...',
    counts: zeroCounts,
  });

  if (hasLocalData(database)) {
    return { status: 'skipped-non-empty', counts: zeroCounts };
  }

  try {
    emit?.({
      stage: 'owners',
      message: 'Downloading owners...',
      counts: zeroCounts,
    });
    const cloudOwners = await fetchAllFromTable(supabase, 'owners', mapCloudOwner, pageSize);

    emit?.({
      stage: 'visits',
      message: 'Downloading visits...',
      counts: { owners: cloudOwners.length, visits: 0, payments: 0 },
    });
    const cloudVisits = await fetchAllFromTable(supabase, 'visits', mapCloudVisit, pageSize);

    emit?.({
      stage: 'payments',
      message: 'Downloading payments...',
      counts: { owners: cloudOwners.length, visits: cloudVisits.length, payments: 0 },
    });
    const cloudPayments = await fetchAllFromTable(
      supabase,
      'payments',
      mapCloudPayment,
      pageSize
    );

    const counts = {
      owners: cloudOwners.length,
      visits: cloudVisits.length,
      payments: cloudPayments.length,
    };

    if (counts.owners === 0 && counts.visits === 0 && counts.payments === 0) {
      emit?.({
        stage: 'done',
        message: 'No cloud backup found yet.',
        counts,
      });
      return { status: 'empty-cloud', counts };
    }

    emit?.({
      stage: 'saving',
      message: 'Saving restored records locally...',
      counts,
    });

    const restoreTime = nowFn();
    const insertResult = restoreBackupData(
      {
        owners: cloudOwners,
        visits: cloudVisits,
        payments: cloudPayments,
        syncedAt: restoreTime,
      },
      database
    );

    if (!insertResult.restored) {
      return { status: 'skipped-non-empty', counts: zeroCounts };
    }

    if (persistLastBackup) {
      await setLastBackupAt(restoreTime);
    }

    emit?.({
      stage: 'done',
      message: 'Restore complete!',
      counts: insertResult.counts,
    });

    return {
      status: 'restored',
      counts: insertResult.counts,
      lastBackupAt: restoreTime,
    };
  } catch (err) {
    return {
      status: 'error',
      counts: zeroCounts,
      error: err instanceof Error ? err.message : 'Restore failed',
    };
  }
}
