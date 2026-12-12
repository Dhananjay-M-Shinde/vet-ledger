# Step 11: Cloud Restore (Pull) on First Login

**Date:** 2026-12-13  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 6 & 9) & [docs/PROMPTS.md](../PROMPTS.md) (Step 11)

## 1. What Was Done

- **[db/queries.ts](../../db/queries.ts):** Added `restoreBackupData(payload)`:
  - Checks `hasLocalData(tx)` inside the SQLite transaction and refuses to overwrite if the local database already has data (`reason: 'local-not-empty'`).
  - Inserts restored `owners`, then `visits`, then `payments` in 50-row chunks (staying well under SQLite's bind-parameter limit), including soft-deleted rows (`deleted = 1`), with `synced_at` set so restored rows are immediately marked backed up.
  - Fires `notifyDbWrite()` after commit so UI state refreshes immediately.
- **[lib/sync.ts](../../lib/sync.ts):** Added `pullRestore(options)`:
  - Checks `!hasLocalData()` before downloading.
  - Downloads all rows for the signed-in vet from `owners`, `visits`, and `payments` using paginated `.range(...)` queries (page size 500), strips cloud-only `vet_id`, and emits stage/count progress updates (`checking` → `owners` → `visits` → `payments` → `saving` → `done`).
  - Persists `lastBackupAt` on successful restore.
- **[lib/syncContext.tsx](../../lib/syncContext.tsx):** Updated `SyncProvider` so on app start / first sign-in:
  - If local SQLite is empty (`!hasLocalData()`), runs `pullRestore` and increments `restoreRevision` on completion.
  - If local SQLite already has data (`hasLocalData()`), skips restore and runs normal `pushBackup`.
  - Exposes `restoring`, `restoreProgress`, `restoreError`, `restoreRevision`, `retryRestore`, and `dismissRestoreError`.
- **[components/RestoreProgressModal.tsx](../../components/RestoreProgressModal.tsx) & [app/_layout.tsx](../../app/_layout.tsx):** Added a modal progress screen during restore showing live stage messages and Owner/Visit/Payment counts, plus Retry / Continue Offline controls if network fails.
- **[app/index.tsx](../../app/index.tsx):** Reloads Home totals and recent visits immediately when `restoreRevision` updates.
- **Unit tests:** Added Step 11 restore tests in [__tests__/sync.test.ts](../../__tests__/sync.test.ts) covering full uninstall/reinstall restore (verifying `getReport` and `listPendingByOwner` match 100%, including soft-deleted rows and pagination), non-empty DB overwrite protection, and empty-cloud handling.

## 2. Decisions & Logic Behind Them

- **Non-empty check both before download and inside the SQLite transaction:** Checking `hasLocalData()` before downloading avoids wasted network traffic, and checking again inside `restoreBackupData`'s transaction guarantees a concurrent save can never be overwritten.
- **50-row insert chunks + paginated `.range()` reads:** Paginating downloads (500/page) avoids Supabase's 1000-row default response cap, and 50-row inserts avoid SQLite's 999-parameter bind limit for large restores.
- **No native rebuild needed:** All Step 11 code is pure JS/TS.

## 3. What To Do Next

1. Reload the app (`npx expo start --dev-client`) and test restore:
   - Sign in on a phone with visits and verify everything is backed up (`"All data backed up"`).
   - Clear app storage (or uninstall & reinstall the dev `.apk`), open the app, sign in with the same vet account, watch the Restore Progress modal download your owners/visits/payments, and verify Home pending totals and lists match exactly.
2. When ready, move on to **Step 12** (Hardening & Acceptance Tests from `SPEC.md` Section 9, 500+ row sync test, and production EAS build prep).
