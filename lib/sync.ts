import type { SupabaseClient } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';
import {
  getPendingSyncCount,
  getPendingSyncRows,
  markRowsSynced,
  type AppDatabase,
  type SyncTableName,
} from '../db/queries';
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
