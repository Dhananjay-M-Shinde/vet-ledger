# Step 10: Cloud Backup (Push) in `lib/sync.ts`

**Date:** 2026-12-13  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 6 & 7) & [docs/PROMPTS.md](../PROMPTS.md) (Step 10)

## 1. What Was Done

- **[db/queries.ts](../../db/queries.ts):**
  - Added `subscribeToDbWrites` / `notifyDbWrite` called on every local SQLite mutation (`createVisit`, `addPayment`, `updateVisit`, `softDeleteVisit`, `softDeletePayment`).
  - Added `getPendingSyncCount()`, `getPendingSyncRows(cutoffMs)`, and `markRowsSynced(tableName, ids, syncedAt, cutoffMs)` querying rows where `synced_at IS NULL OR updated_at > synced_at` (including soft-deleted rows).
- **[lib/dates.ts](../../lib/dates.ts):** Added `formatISTDateTime(ms)` for `"Last backed up"` display in IST.
- **[lib/sync.ts](../../lib/sync.ts):** Implemented `pushBackup`, `computeBackoffMs`, `getLastBackupAt`, and `setLastBackupAt`:
  - Uploads in foreign-key order (`owners` → `visits` → `payments`) in batches (`200` rows per batch).
  - Queries cloud `updated_at` values per batch and only upserts rows where no cloud row exists or `local.updated_at > cloud.updated_at`.
  - Sets `synced_at` locally on success (guarded by `updated_at <= cutoffMs` so concurrent edits re-sync) and persists `lastBackupAt` in `expo-sqlite/kv-store`.
  - Leaves failed rows unsynced on offline/network errors without blocking UI.
- **[lib/syncContext.tsx](../../lib/syncContext.tsx):** Added `SyncProvider` and `useSync()` triggering non-blocking backup on:
  - App start / sign-in
  - App returning to foreground (`AppState`)
  - Every local DB write (`subscribeToDbWrites`)
  - Periodic 30s foreground timer + exponential backoff retries (`2s → 4s → 8s → ... → 60s`) when offline/failing
  - Manual `"Back up now"` action
- **[supabase/schema.sql](../../supabase/schema.sql):** Added `public.keep_newer_updated_at()` `BEFORE UPDATE` trigger on `owners`, `visits`, and `payments` as a server-side guard against stale overwrites.
- **[app/_layout.tsx](../../app/_layout.tsx), [app/index.tsx](../../app/index.tsx), [app/settings.tsx](../../app/settings.tsx):**
  - Mounted `SyncProvider` inside `AuthProvider`.
  - Added live backup status chip on Home (`"All data backed up"`, `"N entries waiting to back up"`, `"Backing up..."`, or `"Not signed in"`) with a 1-tap **Back up** action when entries are waiting.
  - Enabled live status, `"Last backed up"`, error details, and **"Back up now"** in Settings.
- **Unit tests:** Added `formatISTDateTime` test in [__tests__/money-and-dates.test.ts](../../__tests__/money-and-dates.test.ts) and full `pushBackup` test suite in [__tests__/sync.test.ts](../../__tests__/sync.test.ts).

## 2. Decisions & Logic Behind Them

- **No extra native network library needed:** Adding `@react-native-community/netinfo` or `expo-network` would require an EAS native rebuild. Combining `AppState` foreground triggers, immediate post-save triggers, a 30s active timer, and exponential backoff (`2s..60s`) retries uploads promptly once connectivity returns without needing any native rebuild.
- **Dual timestamp guard (client + Postgres trigger):** Filtering by `local.updated_at > cloud.updated_at` in `lib/sync.ts` plus the `keep_newer_updated_at()` trigger in `supabase/schema.sql` enforces `SPEC.md` Section 6 ("Only overwrite the cloud row if the incoming `updated_at` is newer") both client-side and atomically in Postgres.
- **`cutoffMs` guard in `markRowsSynced`:** Prevents an in-flight upload from marking a row synced if the user edited that row locally while the network request was still running.
- **No native rebuild needed:** All Step 10 code is pure JS/TS.

## 3. What To Do Next

1. *(Optional, recommended)* Re-run [supabase/schema.sql](../../supabase/schema.sql) in **Supabase Dashboard → SQL Editor** so the `keep_newer_updated_at()` server triggers are active too.
2. Reload the app (`npx expo start --dev-client`), sign in under **Settings**, toggle Airplane Mode on/off while adding visits, and watch Home transition from **"N entries waiting to back up"** to **"All data backed up"**.
3. When ready, move on to **Step 11** (**Restore / Pull** on a fresh phone when signing in with an empty local database).
