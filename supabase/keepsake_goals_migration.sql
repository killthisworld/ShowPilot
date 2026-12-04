-- Job 496: goals set from "How it went" and nights kept as keepsakes.
-- Both tables are private to their owner.

create table if not exists public.keepsake_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  idea_key text not null,
  title text not null,
  metric text not null,
  target numeric,
  comparator text not null default 'gte' check (comparator in ('gte','lte')),
  source_show uuid,
  source_date date,
  status text not null default 'open' check (status in ('open','met','missed','exceeded','retired')),
  checked_show uuid,
  result numeric,
  checked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists keepsake_goals_owner_idx on public.keepsake_goals (owner_id, status);
alter table public.keepsake_goals enable row level security;
drop policy if exists keepsake_goals_owner on public.keepsake_goals;
create policy keepsake_goals_owner on public.keepsake_goals
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table if not exists public.saved_nights (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  show_id uuid not null,
  title text,
  event_date date,
  snapshot jsonb not null default '{}'::jsonb,
  saved_at timestamptz not null default now(),
  unique (owner_id, show_id)
);
alter table public.saved_nights enable row level security;
drop policy if exists saved_nights_owner on public.saved_nights;
create policy saved_nights_owner on public.saved_nights
  for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
