# Step 13 — Cow Owner Profiles, Livestock Count & Quick Visit Creation

## What Was Built
1. **Schema & Migration (`db/schema.ts`, `db/migrations/0001_rapid_doorman.sql`, `supabase/schema.sql`)**
   - Added `livestock_count integer DEFAULT 0 NOT NULL` to `owners` so each cow owner stores total livestock owned independently of visit treatment counts.
   - Generated Drizzle SQLite migration `0001_rapid_doorman.sql` (wired into `db/migrations/migrations.js`) so existing local databases upgrade automatically on app start.
   - Updated `supabase/schema.sql` (`livestock_count integer not null default 0` + idempotent `alter table public.owners add column if not exists ...`) and `lib/sync.ts` (`mapCloudOwner`) so cloud backup & restore round-trip `livestock_count`.

2. **Database Queries (`db/queries.ts`)**
   - Added `createOwner`, `updateOwner`, `getOwnerById`, and `listOwners` (including owners with zero visits, search filtering across name/mobile/village, and computed visit & rupee totals).
   - Extended `getOwnerLedger` to include explicit `totalVisits` and `totalLivestock` alongside `totalBilled`, `totalPaid`, and `totalPending`.
   - Preserved normalized 10-digit mobile uniqueness across active owners (`deleted = 0`) and bumped `updated_at` on every mutation for automatic Supabase backup.

3. **UI Screens & Navigation**
   - **`app/owners.tsx`**: Searchable Cow Owners directory with **+ Add Owner** button, showing livestock count, visit count, and pending/settled status for each owner.
   - **`components/OwnerForm.tsx` & `lib/ownerSchema.ts`**: Shared Zod-validated create/edit owner form (`Name`, `Mobile`, `Village`, `Total Livestock` with `-`/`+` stepper).
   - **`app/owner/new.tsx` & `app/owner/edit/[id].tsx`**: Create and edit owner profile screens.
   - **`app/owner/[id].tsx`**: Upgraded Owner Profile screen showing profile info, **Edit** & **Call** buttons, **Total Pending** banner, **Total Visits**, **Total Livestock**, **Total Money**, **Total Received**, a **+ Add Visit** button pre-filled with the owner's details, and the full visit history list.
   - **`app/index.tsx`, `app/add-visit.tsx`, `app/visit/[id].tsx`, `app/_layout.tsx`**: Added **Owners** to Home quick links, wired pre-filled owner parameters into `Add Visit`, and added a quick **Owner Profile** link on Visit Detail.

4. **Documentation & Tests**
   - Updated `docs/SPEC.md` for the `owners.livestock_count` column and Owner Directory / Profile screens.
   - Added unit tests in `__tests__/queries.test.ts`, `__tests__/sync.test.ts`, and `__tests__/owner-schema.test.ts`.

## One-Time Cloud Setup Required
Run this in **Supabase Dashboard -> SQL Editor** before syncing owner livestock counts to the cloud:
```sql
alter table public.owners add column if not exists livestock_count integer not null default 0;
notify pgrst, 'reload schema';
```
