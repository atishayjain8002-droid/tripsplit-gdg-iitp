-- TripSplit Supabase PostgreSQL Schema
-- Run this script in your Supabase SQL Editor to provision all tables, indexes, and policies.

create extension if not exists "pgcrypto";

-- 1. Trips
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  origin text not null,
  destination text not null,
  start_date date not null,
  end_date date not null,
  base_currency text not null default 'INR',
  join_code text not null unique,
  status text not null default 'active' check (status in ('active', 'closed')),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 2. Trip Members (supports Admin/Member roles, late joiners via join_date, early leavers via leave_date)
create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  join_date date not null,
  leave_date date,
  is_active boolean not null default true,
  avatar_color text not null default '#1D4ED8',
  created_at timestamptz not null default now()
);

create index if not exists idx_trip_members_trip_id on public.trip_members(trip_id);

-- 3. Multi-Stop Route Stops & Leg Metadata (mode_to_next connects stop[i] -> stop[i+1])
create table if not exists public.trip_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  position integer not null,
  name text not null,
  stop_type text not null default 'stop' check (stop_type in ('origin', 'stop', 'destination')),
  arrival_datetime timestamptz,
  departure_datetime timestamptz,
  stay_duration text,
  notes text,
  mode_to_next text check (mode_to_next in ('Car', 'Cab', 'Bus', 'Train', 'Flight', 'Bike/Two-wheeler', 'Walking')),
  leg_duration text,
  leg_distance_km numeric(10, 2),
  leg_notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_trip_stops_trip_order on public.trip_stops(trip_id, position);

-- 4. Expenses (stored in integer minor units `amount_cents` for deterministic exact math)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  amount_cents bigint not null check (amount_cents > 0),
  category text not null check (category in ('Stay', 'Food', 'Transport', 'Activities', 'Shopping', 'Other')),
  expense_date date not null,
  paid_by_member_id uuid not null references public.trip_members(id) on delete restrict,
  split_type text not null default 'equal' check (split_type in ('equal', 'exact')),
  is_fixed_advance boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_expenses_trip_date on public.expenses(trip_id, expense_date);

-- 5. Expense Splits (exact integer share per included member)
create table if not exists public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses(id) on delete cascade,
  member_id uuid not null references public.trip_members(id) on delete cascade,
  share_cents bigint not null check (share_cents >= 0),
  admin_override boolean not null default false,
  unique (expense_id, member_id)
);

create index if not exists idx_expense_splits_expense_id on public.expense_splits(expense_id);

-- 6. Collaborative Group Packing & Task Checklist
create table if not exists public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  category text not null default 'Group Tasks' check (category in ('Documents', 'Clothing', 'Gear & Tech', 'Health & Toiletries', 'Group Tasks')),
  assigned_member_id uuid references public.trip_members(id) on delete set null,
  due_date date,
  is_completed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_checklist_trip_id on public.checklist_items(trip_id);

-- Row Level Security (public link-sharing workspace access; restrict further if adding Supabase Auth)
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_stops enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;
alter table public.checklist_items enable row level security;

create policy "Allow trip access via public link" on public.trips for all using (true) with check (true);
create policy "Allow trip_members access" on public.trip_members for all using (true) with check (true);
create policy "Allow trip_stops access" on public.trip_stops for all using (true) with check (true);
create policy "Allow expenses access" on public.expenses for all using (true) with check (true);
create policy "Allow expense_splits access" on public.expense_splits for all using (true) with check (true);
create policy "Allow checklist_items access" on public.checklist_items for all using (true) with check (true);

-- Enable Supabase Realtime (postgres_changes) for cross-device live sync
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'trips',
    'trip_members',
    'trip_stops',
    'expenses',
    'expense_splits',
    'checklist_items'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
