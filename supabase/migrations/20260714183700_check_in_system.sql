-- ============================================================================
-- Migration 011: Check-In System
-- New tables for job task check-ins (talents/contractors) and
-- equipment rental check-ins (receive/return).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Phase 1: Job Check-Ins (talents & contractors check in before tasks)
-- ---------------------------------------------------------------------------
create table if not exists public.job_check_ins (
  id              uuid primary key default uuid_generate_v4(),
  proposal_id     uuid not null references public.proposals(id) on delete cascade,
  job_id          uuid not null references public.jobs(id) on delete cascade,
  user_id         uuid not null references public.profiles(id),
  location_lat    numeric,
  location_lng    numeric,
  device_info     text,
  ip_address      text,
  checked_in_at   timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

create index if not exists idx_job_check_ins_proposal on public.job_check_ins(proposal_id);
create index if not exists idx_job_check_ins_job     on public.job_check_ins(job_id);
create index if not exists idx_job_check_ins_user    on public.job_check_ins(user_id);

alter table public.job_check_ins enable row level security;
create policy "Staff can read job check_ins"
  on public.job_check_ins for select
  using (public.is_staff());
create policy "Staff can manage job check_ins"
  on public.job_check_ins for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- Phase 2: Rental Check-Ins (renters check in to receive/return equipment)
-- ---------------------------------------------------------------------------
create table if not exists public.rental_check_ins (
  id              uuid primary key default uuid_generate_v4(),
  rental_id       uuid not null references public.rentals(id) on delete cascade,
  user_id         uuid not null references public.profiles(id),
  type            text not null check (type in ('receive', 'return')),
  location_lat    numeric,
  location_lng    numeric,
  device_info     text,
  ip_address      text,
  notes           text,
  checked_in_at   timestamptz not null default now(),
  created_at      timestamptz not null default now()
);

create index if not exists idx_rental_check_ins_rental on public.rental_check_ins(rental_id);
create index if not exists idx_rental_check_ins_user   on public.rental_check_ins(user_id);
create index if not exists idx_rental_check_ins_type   on public.rental_check_ins(type);

alter table public.rental_check_ins enable row level security;
create policy "Staff can read rental check_ins"
  on public.rental_check_ins for select
  using (public.is_staff());
create policy "Staff can manage rental check_ins"
  on public.rental_check_ins for all
  using (public.is_staff());

grant usage on schema public to authenticated, anon;
grant all privileges on all tables in schema public to authenticated, anon;
