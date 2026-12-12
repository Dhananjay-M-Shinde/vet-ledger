# Step 12c: Safe Sign-Out Guard & Local Data Wipe

**Date:** 2026-12-13  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 6 & 7)

## 1. What Was Changed

- **[db/queries.ts](../../db/queries.ts):** Added `clearLocalData()` which deletes all local rows (`payments` → `visits` → `owners`) inside a single transaction, throwing an error if `getPendingSyncCount() > 0` so unsynced data can never be lost.
- **[lib/supabase.ts](../../lib/supabase.ts) & [lib/sync.ts](../../lib/sync.ts):** Added `clearBoundVetId()` and `clearLastBackupAt()` to clean up stored account binding and backup timestamps on sign-out.
- **[lib/auth.tsx](../../lib/auth.tsx):** Updated `signOut()` to verify `getPendingSyncCount() === 0`, clear local SQLite via `clearLocalData()`, clear `bound_vet_id` and `last_backup_at`, and call `supabase.auth.signOut({ scope: 'local' })`.
- **[lib/syncContext.tsx](../../lib/syncContext.tsx):** Resets `lastBackupAt` to `null` when signed out.
- **[app/settings.tsx](../../app/settings.tsx):** Updated the **Sign Out** flow:
  - If `getPendingSyncCount() > 0` (or currently syncing): blocks sign-out with a **"Back Up Before Signing Out"** dialog instructing the user to connect to the internet and providing an inline **Back up now** button.
  - Once all data is backed up (`pendingCount === 0`): shows a **Sign Out?** confirmation dialog noting local data will be cleared and can be restored anytime on next sign-in.
- **[__tests__/queries.test.ts](../../__tests__/queries.test.ts):** Added unit tests verifying `clearLocalData` blocks when unsynced rows exist and clears all tables once synced.

## 2. Decisions & Logic Behind Them

- **Preventing accidental data loss and cross-account mixing:** Because local SQLite does not store `vet_id`, wiping local data on sign-out allows switching between `satyajeet`, `dhananjay`, and `sagar` on one device cleanly (restoring the newly signed-in vet's cloud data), while refusing sign-out until `pendingCount === 0` guarantees no offline visits or payments are ever discarded.
- **`{ scope: 'local' }` on `supabase.auth.signOut`:** Ensures sign-out succeeds immediately once data is already backed up, even if connectivity drops right after backup completes.
- **No native rebuild needed:** All changes are pure JS/TS.
