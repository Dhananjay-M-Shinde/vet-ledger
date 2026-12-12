-- Run this once in Supabase Dashboard -> SQL Editor -> New query.

-- 1. Cloud vet profile/mapping table (identifies each vet_id in Supabase)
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
  livestock_count integer not null default 0,
  created_at bigint not null,
  updated_at bigint not null,
  deleted integer not null default 0,
  synced_at bigint
);

alter table public.owners add column if not exists livestock_count integer not null default 0;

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

-- 3. Indexes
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

-- Drop & recreate policies so this script is safe to re-run
drop policy if exists "own profile" on public.vets;
create policy "own profile" on public.vets
  for select using (id = auth.uid());

drop policy if exists "own rows" on public.owners;
create policy "own rows" on public.owners
  for all using (vet_id = auth.uid()) with check (vet_id = auth.uid());

drop policy if exists "own rows" on public.visits;
create policy "own rows" on public.visits
  for all using (vet_id = auth.uid()) with check (vet_id = auth.uid());

drop policy if exists "own rows" on public.payments;
create policy "own rows" on public.payments
  for all using (vet_id = auth.uid()) with check (vet_id = auth.uid());

-- 5. Table grants for PostgREST roles (RLS still enforces per-vet isolation)
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.vets, public.owners, public.visits, public.payments to service_role;
grant select on table public.vets to authenticated;
grant select, insert, update, delete on table public.owners, public.visits, public.payments to authenticated;

-- 6. Guard against stale offline retries overwriting newer cloud rows
create or replace function public.keep_newer_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.updated_at <= old.updated_at then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists owners_keep_newer_updated_at on public.owners;
create trigger owners_keep_newer_updated_at
  before update on public.owners
  for each row execute function public.keep_newer_updated_at();

drop trigger if exists visits_keep_newer_updated_at on public.visits;
create trigger visits_keep_newer_updated_at
  before update on public.visits
  for each row execute function public.keep_newer_updated_at();

drop trigger if exists payments_keep_newer_updated_at on public.payments;
create trigger payments_keep_newer_updated_at
  before update on public.payments
  for each row execute function public.keep_newer_updated_at();

notify pgrst, 'reload schema';
