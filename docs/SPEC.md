# PashuMitra (Vet Visit Ledger) - Phase 1 Spec

Android app for a veterinary doctor (Satyajeet) to record farm visits, fees and payments, and to see pending dues. Offline-first with automatic cloud backup.

## 1. Scope

**In Phase 1**
- Add, edit and view visits (offline)
- Create, update and view cow owner profiles (including total livestock, visit & payment summary)
- Owner autocomplete and phone Contacts picker
- Quick disease/village chips and calendar date steppers
- Record single-visit payments or lump-sum owner collections (FIFO across oldest unpaid visits)
- Pending dues list with Call and WhatsApp/Share reminder buttons
- Reports (day, month, custom range with calendar picker)
- Search (visits and owners)
- Account login (Supabase Email/Password for provisioned vets), automatic backup to cloud, restore on a new phone
- Backup status indicator

**Not in Phase 1:** PIN lock, Excel export, Marathi/Hindi, multi-device live sync, multi-user roles, subscriptions.

## 2. Stack

- TypeScript, React Native + Expo (Android), Expo Router
- expo-sqlite + Drizzle ORM (local source of truth)
- React Hook Form + Zod
- React Native Paper
- Supabase (Postgres, Auth with admin-provisioned Email/Password accounts, Row Level Security)
- EAS Build (development build needed; Expo Go is not enough)

## 3. Core rules

1. **Local SQLite is the source of truth.** Every screen reads and writes locally and never waits for the network.
2. **Money is stored as integer rupees** (whole rupees only, e.g. Rs 4,000 = `4000`). Never use floats or paise decimals. Format with Indian grouping in the UI.
3. **Pending is always computed**, never stored: `pending = visit.total_fee - SUM(payments.amount)` for non-deleted payments.
4. **The amount received at visit time is saved as a payment row** (dated the visit date), so there is a single source of truth for money received.
5. **IDs are UUIDs** generated on the device.
6. **Soft delete only** (`deleted = 1`) so deletions can sync.
7. A payment cannot exceed the visit's current pending amount.
8. Dates: `visit_date` is a `YYYY-MM-DD` string in local time (IST). Timestamps (`created_at`, `updated_at`) are epoch milliseconds.

## 4. Local database (SQLite / Drizzle)

### owners
| column | type | notes |
|---|---|---|
| id | text PK | UUID |
| name | text NOT NULL | |
| mobile | text NOT NULL | 10 digits, normalized (strip +91, spaces) |
| village | text | |
| livestock_count | integer | default 0, total livestock owned |
| created_at | integer | epoch ms |
| updated_at | integer | epoch ms, update on every change |
| deleted | integer | 0/1 |
| synced_at | integer NULL | last successful upload time |

Unique index on `mobile` (where deleted = 0). Entering an existing mobile reuses that owner.

### visits
| column | type | notes |
|---|---|---|
| id | text PK | UUID |
| owner_id | text FK | owners.id |
| visit_date | text | YYYY-MM-DD |
| location | text | village/farm where he visited |
| animal_type | text | e.g. Cow, Buffalo, Goat (free text with suggestions) |
| animal_count | integer | default 1 |
| disease | text NOT NULL | |
| treatment | text | medicine/notes |
| total_fee | integer | whole rupees |
| created_at, updated_at, deleted, synced_at | | as above |

### payments
| column | type | notes |
|---|---|---|
| id | text PK | UUID |
| visit_id | text FK | visits.id |
| payment_date | text | YYYY-MM-DD |
| amount | integer | whole rupees, > 0 |
| note | text | optional |
| created_at, updated_at, deleted, synced_at | | as above |

### Key queries
- Pending per visit: `total_fee - COALESCE(SUM(amount),0)` over non-deleted payments.
- Pending per owner: sum of pending across that owner's non-deleted visits, only owners with pending > 0, sorted descending.
- Report for range: sum of `total_fee` for visits in range (billed); sum of `amount` for payments with `payment_date` in range (collected); overall pending as of today.

## 5. Cloud database (Supabase)

Mirror the three tables with the same columns, plus `vet_id uuid not null default auth.uid()`. Use `uuid` for ids, `bigint` for rupee and epoch columns. The local app does not store `vet_id`; it is added by Supabase on insert.

Also maintain a cloud-only `vets` mapping table (`id uuid primary key references auth.users(id) on delete cascade`, `username text unique not null`, `full_name text not null`, `created_at timestamptz not null default now()`) for the admin-provisioned users (`satyajeet`, `dhananjay`, `sagar`) with RLS enabled (`id = auth.uid()`).

```sql
alter table vets enable row level security;
alter table owners enable row level security;
alter table visits enable row level security;
alter table payments enable row level security;

create policy "own profile" on vets
  for select using (id = auth.uid());

create policy "own rows" on owners
  for all using (vet_id = auth.uid()) with check (vet_id = auth.uid());
-- repeat the same policy for visits and payments
```

Add an index on `(vet_id, updated_at)` for each table.

## 6. Sync rules (one-way backup + restore)

**Backup (push)**
- A row needs upload when `synced_at IS NULL OR updated_at > synced_at`.
- Triggers: app start, app foreground, after every save, network regained, and a periodic timer.
- Upload order: owners, then visits, then payments (foreign keys).
- Use upsert on `id`. Only overwrite the cloud row if the incoming `updated_at` is newer.
- On success set `synced_at = now`. On failure do nothing and retry later with backoff.

**Restore (pull)**
- On first login, if the local database is empty, download all rows for the signed-in vet (owners, visits, payments) and insert locally, including soft-deleted ones. Show a progress screen.
- If the local database already has data, do not overwrite it; just push.

**Status indicator (home screen)**
- "All data backed up" when no rows need upload.
- "N entries waiting to back up" when some do.
- "Last backed up: <date time>" always visible in Settings.
- "Not signed in" warning if not signed in yet (the app works, but a banner nudges him to sign in).

## 7. Screens

### Home
- Large card: total pending amount (all owners)
- Today: visits count, billed, collected
- Primary button: **+ Add Visit**
- Quick links: Owners, Pending, Reports, Search
- Backup status chip

### Add / Edit Visit
Fields in order: Date (default today), Owner (autocomplete by name or mobile; selecting fills mobile and village), Mobile (manual entry or pick from phone Contacts), Village/Location, Animal type, Animal count, Disease, Treatment/notes, Total fee, Received now, **Remaining (live, read-only)**.
- Numeric keypad for money, mobile and count
- Validation: name, mobile (10 digits), disease and total fee required; received <= total fee
- Save returns to Home with a confirmation, and an "Add another" option
- Edit mode: total fee editable; payments are edited from the visit detail screen

### Visit Detail
- All visit fields, total, received, remaining
- Direct **Call** button on the owner's mobile number and **Owner Profile ›** shortcut
- List of payments (date, amount, note), with an **Add payment** button
- Edit and Delete (soft delete, with confirm)

### Pending
- List grouped by owner: name, village, pending total, number of visits with dues
- **Remind** (WhatsApp/Share due summary) and **Call** buttons on each row
- Tap goes to Owner Profile

### Owners Directory
- Search all active owners by name, mobile, or village
- **+ Add Owner** button
- List showing livestock count, visit count, and pending/paid status; tap goes to Owner Profile

### Owner Profile & Ledger
- Owner profile details (name, mobile, village, total livestock) with Call and Edit Profile buttons
- Totals: total visits, total livestock, total money (billed), total received (paid), and total pending
- **Collect Payment** (lump-sum FIFO allocation across oldest unpaid visits) and **Remind** buttons when dues > 0
- **+ Add Visit** button pre-filled with that owner's details
- All visits with total, paid, pending, and an Add payment shortcut

### Reports
- Range picker: Today, This week, This month, Custom
- Numbers: Billed, Collected, Pending (overall)
- List of visits in range below

### Search
- One box searching owner name, mobile, village, disease, with results as visit rows

### Settings
- Account sign-in/out (username or email + password)
- Backup status, "Back up now", last backup time
- App version

## 8. UI guidelines
- Large touch targets, minimum 48dp
- High contrast for sunlight; amounts shown in a bold, large font
- Rupee format with Indian digit grouping (e.g. Rs 1,25,000)
- Pending amounts in a warning color; fully paid in a calm color
- No deep menus: everything reachable from Home in at most two taps

## 9. Acceptance tests
1. In airplane mode, add 3 visits with partial payments; all appear and totals are correct.
2. Reconnect; the status moves from "3 entries waiting" to "All data backed up".
3. Uninstall, reinstall, sign in; all data is restored exactly (compare pending totals).
4. Adding a payment equal to the remaining makes pending 0; a larger payment is rejected.
5. Entering an existing mobile reuses the owner and does not create a duplicate.
6. Editing a visit's fee recalculates pending everywhere.
7. Deleting a visit removes it from pending and reports, and the deletion syncs.
8. Totals use integer rupees throughout (no rounding drift).

## 10. Risks to remember
- Lost phone before first backup means lost data, so push him to sign in on day one.
- Test sync with long offline periods and many rows.
- Pin Expo SDK and library versions to avoid AI-generated mismatches.
