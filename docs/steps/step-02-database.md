# Step 2: Local Database Layer, Money & Date Helpers

**Date:** 2026-12-12  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 3 & 4) & [AGENTS.md](../../AGENTS.md)

## 1. What Was Done

### Schema & Migrations
- **[db/schema.ts](../../db/schema.ts):** Defined Drizzle SQLite tables `owners`, `visits`, and `payments` matching `SPEC.md` Section 4:
  - Text UUID primary keys (`id`), integer paise (`total_fee`, `amount`), `YYYY-MM-DD` dates (`visit_date`, `payment_date`), epoch-ms `created_at` / `updated_at` / nullable `synced_at`, and `deleted` (`0` / `1`, default `0`).
  - Partial unique index `owners_mobile_active_idx` on `owners(mobile) WHERE deleted = 0`.
  - Supporting indexes on `visits(owner_id)`, `visits(visit_date)`, `payments(visit_id)`, and `payments(payment_date)`.
- **[drizzle.config.ts](../../drizzle.config.ts):** Configured `drizzle-kit` with `dialect: 'sqlite'`, `driver: 'expo'`, `schema: './db/schema.ts'`, and `out: './db/migrations'`.
- **Generated Migration Files:** Ran `npx drizzle-kit generate` to produce [db/migrations/0000_modern_lilith.sql](../../db/migrations/0000_modern_lilith.sql), [db/migrations/migrations.js](../../db/migrations/migrations.js), and `db/migrations/meta/`.
- **[db/client.ts](../../db/client.ts):** Opened `vet-ledger.db` synchronously via `expo-sqlite` (`openDatabaseSync`), enabled `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`, and exported the Drizzle `db` instance.
- **[app/_layout.tsx](../../app/_layout.tsx):** Wired `useMigrations(db, migrations)` from `drizzle-orm/expo-sqlite/migrator` so migrations execute automatically on app start before rendering screens.
- **Metro / Babel / TypeScript `.sql` support:**
  - [babel.config.js](../../babel.config.js): Added `babel-plugin-inline-import` for `.sql` files and resolved `babel-preset-expo` via `expo`'s dependency tree.
  - [metro.config.js](../../metro.config.js): Added `'sql'` to `config.resolver.sourceExts` so Metro bundles Drizzle's imported `.sql` migration files.
  - [types/sql.d.ts](../../types/sql.d.ts): Added module declaration for `*.sql` imports.

### Helpers & Typed Queries
- **[lib/money.ts](../../lib/money.ts):** Implemented `rupeesToPaise`, `paiseToRupees`, and `formatINR` (Indian digit grouping, e.g. `Rs 1,25,000`) using integer paise and string/integer math with safe-integer validation.
- **[lib/dates.ts](../../lib/dates.ts):** Implemented `toISTDateString`, `todayIST`, `nowEpochMs`, and `isValidDateString` using a fixed UTC+05:30 offset so IST dates do not depend on device or CI timezone settings.
- **[lib/uuid.ts](../../lib/uuid.ts):** Implemented `generateUUID()` via `expo-crypto`'s `randomUUID()`.
- **[db/queries.ts](../../db/queries.ts):** Implemented `normalizeMobile`, `createVisit`, `addPayment`, `getVisitWithTotals`, `listPendingByOwner`, `getReport`, `searchVisits`, `softDeleteVisit`, and `softDeletePayment`. Every write sets `updated_at` and uses crypto-safe UUIDs.

### Unit Tests & Verification
- **[jest.config.js](../../jest.config.js):** Configured Jest using the `jest-expo` preset.
- **[__tests__/money-and-dates.test.ts](../../__tests__/money-and-dates.test.ts):** Verified `rupeesToPaise` (including `0.1 + 0.2`, comma formatting, rounding, large amounts), `paiseToRupees`, `formatINR`, and IST date handling.
- **[__tests__/queries.test.ts](../../__tests__/queries.test.ts):** Executed real SQLite queries against the generated migration SQL via `sql.js` (`drizzle-orm/sql-js`), verifying atomic transactions in `createVisit`, owner reuse & partial unique index on `mobile`, `addPayment` bounds checks, join-multiplication-free `listPendingByOwner`, `getReport`, `searchVisits`, and cascading `softDeleteVisit` / `softDeletePayment`.
- **Checks run after final edit:**
  - `npm run typecheck` (`tsc --noEmit`): passed with 0 errors.
  - `npm test` (`jest`): 2 test suites passed, 16 tests passed.

## 2. Decisions & Logic Behind Them

- **Why `babel-config` + `metro.config.js` were added:** `drizzle-kit` with `driver: 'expo'` generates `db/migrations/migrations.js`, which directly `import`s `.sql` files. Metro does not treat `.sql` as source code by default, so `config.resolver.sourceExts.push('sql')` in `metro.config.js` plus `babel-plugin-inline-import` (`{ extensions: ['.sql'] }`) in `babel.config.js` is the minimal setup required for `useMigrations` to bundle SQL migrations into the app. In `babel.config.js`, `babel-preset-expo` is resolved relative to `expo` because Expo SDK 58 nests `babel-preset-expo` inside `node_modules/expo/node_modules/`.
- **Why `expo-crypto` was added for UUIDs:** React Native's Hermes runtime on Android does not ship `globalThis.crypto.randomUUID` natively. `expo-crypto` provides OS-backed CSPRNG UUIDv4 generation on Android without falling back to `Math.random()`.
- **Why `db/queries.ts` accepts an optional `database` parameter:** Production callers omit it and use `db` from [db/client.ts](../../db/client.ts) (loaded lazily), while Jest tests pass an in-memory `sql.js` Drizzle database (`BaseSQLiteDatabase<'sync', ...>`). This lets tests run the exact Drizzle queries and generated `.sql` migration against real SQLite instead of mocking query builders.
- **Avoiding SQL join multiplication in `listPendingByOwner` and `searchVisits`:** Joining `visits` directly with `payments` multiplies `visits.total_fee` by the number of payment rows. Using a `visit_paid` CTE (`GROUP BY payments.visit_id WHERE deleted = 0`) keeps every visit's `total_fee` counted once.
- **Cascading soft delete in `softDeleteVisit`:** Soft-deleting a visit also sets `deleted = 1` and `updated_at` on its active child payments in the same transaction so `getReport` (`collected`) and future cloud sync stay consistent.
- **New packages added (and why):**
  - `expo-crypto` (`58.0.9`) — crypto-safe UUIDv4 generation on Android (`generateUUID()`).
  - `babel-plugin-inline-import` (`3.0.0`, dev) — inline `.sql` migration imports required by `drizzle-orm/expo-sqlite/migrator`.
  - `jest-expo` (`58.0.16`, dev), `jest` (`30.5.2`, dev), `@types/jest` (`30.0.0`, dev) — Expo Jest test runner requested for unit tests.
  - `sql.js` (`1.17.0`, dev), `@types/sql.js` (`1.16.1`, dev) — pure-WASM SQLite driver so Jest tests run real SQLite migrations and queries on Windows without native C++ build tools.

## 3. Native Rebuild Notice & What You Need To Do Next

> **Native rebuild required:** Adding `expo-crypto` introduces a new native Expo module (`ExpoCrypto`). Your previously built development `.apk` does **not** contain `expo-crypto` (or the updated native dependencies if any changed).

1. **Rebuild the Android development client `.apk` on EAS** and install the new `.apk` on your phone:
   ```powershell
   eas build --profile development --platform android
   ```
2. **Start Metro for the dev client** once the new `.apk` is installed:
   ```powershell
   npx expo start --dev-client
   ```
   Open the app on your phone and confirm it boots past the automatic SQLite migration on start and still displays `"Vet Ledger"`.
3. **Commit Step 2** in Git before moving on to **Step 3 / Step 4** (Add Visit screen).
