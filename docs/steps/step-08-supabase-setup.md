# Step 8: Supabase Setup (Manual Guide — Email/Password + 3 Vet Accounts)

**Date:** 2026-12-13  
**Spec Reference:** [docs/SPEC.md](../SPEC.md) (Sections 5 & 6) & [docs/PROMPTS.md](../PROMPTS.md) (Step 8)

This step is performed manually in the Supabase Dashboard and your local `.env` / `.env.local` file.

---

## 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and sign in.
2. Click **New project**, name it `vet-ledger`, save a strong database password, and pick **Mumbai (`ap-south-1`)**.
3. Under **Project Settings → API Keys**, copy:
   - **Project URL** (`https://<project-ref>.supabase.co`)
   - **Publishable key** (`SUPABASE_PUBLISHABLE_KEY`, `sb_publishable_...` — or the legacy `anon` key).  
     *(Never use `SUPABASE_SECRET_KEY` in the mobile app.)*

---

## 2. Create Tables, `vets` Map, Indexes, and RLS Policies

Open **SQL Editor → New query** in Supabase and run:

```sql
-- 1. Cloud vet profile/mapping table (lets you identify each vet_id in Supabase)
create table if not exists public.vets (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null,
  created_at timestamptz not null default now()
);

-- 2. Ledger tables (matching local SQLite columns + vet_id uuid default auth.uid())
create table if not exists public.owners (
  id uuid primary key,
  vet_id uuid not null default auth.uid(),
  name text not null,
  mobile text not null,
  village text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted integer not null default 0,
  synced_at bigint
);

create table if not exists public.visits (
  id uuid primary key,
  vet_id uuid not null default auth.uid(),
  owner_id uuid not null references public.owners(id),
  visit_date text not null,
  location text,
  animal_type text,
  animal_count integer not null default 1,
  disease text not null,
  treatment text,
  total_fee bigint not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted integer not null default 0,
  synced_at bigint
);

create table if not exists public.payments (
  id uuid primary key,
  vet_id uuid not null default auth.uid(),
  visit_id uuid not null references public.visits(id),
  payment_date text not null,
  amount bigint not null,
  note text,
  created_at bigint not null,
  updated_at bigint not null,
  deleted integer not null default 0,
  synced_at bigint
);

-- 3. Indexes (SPEC.md sections 4 & 5)
create unique index if not exists owners_vet_mobile_active_idx
  on public.owners (vet_id, mobile)
  where (deleted = 0);

create index if not exists owners_vet_updated_idx on public.owners (vet_id, updated_at);
create index if not exists visits_vet_updated_idx on public.visits (vet_id, updated_at);
create index if not exists payments_vet_updated_idx on public.payments (vet_id, updated_at);

-- 4. Row Level Security (strict isolation per vet)
alter table public.vets enable row level security;
alter table public.owners enable row level security;
alter table public.visits enable row level security;
alter table public.payments enable row level security;

create policy "own profile" on public.vets
  for select using (id = auth.uid());

create policy "own rows" on public.owners
  for all using (vet_id = auth.uid()) with check (vet_id = auth.uid());

create policy "own rows" on public.visits
  for all using (vet_id = auth.uid()) with check (vet_id = auth.uid());

create policy "own rows" on public.payments
  for all using (vet_id = auth.uid()) with check (vet_id = auth.uid());
```

---

## 3. Create the 3 Vet Accounts & Lock Down Sign-Ups

1. **Disable public sign-ups:**
   - Go to **Authentication → Sign In / Providers** (or **Authentication → Settings**).
   - Ensure **Email** provider is ON.
   - Turn **OFF** **Allow new users to sign up** so only accounts you create can log in.
2. **Create the 3 users manually:**
   - Go to **Authentication → Users → Add user → Create new user**.
   - Create each user with **Auto Confirm User** checked:
     - `satyajeet@vetledger.app` + password for Satyajeet
     - `dhananjay@vetledger.app` + password for Dhananjay
     - `sagar@vetledger.app` + password for Sagar
3. **Populate the `public.vets` mapping table:**
   - Run this in **SQL Editor** right after creating the 3 users:
   ```sql
   insert into public.vets (id, username, full_name)
   select id,
          split_part(email, '@', 1) as username,
          initcap(split_part(email, '@', 1)) as full_name
   from auth.users
   where email in (
     'satyajeet@vetledger.app',
     'dhananjay@vetledger.app',
     'sagar@vetledger.app'
   )
   on conflict (id) do nothing;
   ```
   - Verify with `select * from public.vets;` — you will see all 3 UUIDs mapped to `satyajeet`, `dhananjay`, and `sagar`.
   - As the Supabase project owner, you can query any table joined with `public.vets` in SQL Editor (e.g., `select v.username, o.name, vis.* from visits vis join vets v on v.id = vis.vet_id join owners o on o.id = vis.owner_id;`), while inside the app each user can only access their own rows via RLS (`vet_id = auth.uid()`).

---

## 4. Environment Variables in `.env` (or `.env.local`)

Ensure your `.env` (or `.env.local`) contains only:
```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

---

## 5. What Was Updated in This Repo

- [docs/SPEC.md](../SPEC.md) — Updated auth model from Google OAuth to Supabase Email/Password with admin-provisioned accounts and added the cloud `vets` mapping table in Section 5.
- [docs/steps/step-08-supabase-setup.md](step-08-supabase-setup.md) — Updated SQL and instructions for Email/Password + `public.vets` mapping for `satyajeet`, `dhananjay`, and `sagar`.

## 6. What To Do Next

Once you run the SQL and create the 3 users in Supabase, let me know and we will implement **Step 9** (Settings screen with username/password sign-in, sign-out, Home sign-in nudge banner, and active `vet_id` tracking).
