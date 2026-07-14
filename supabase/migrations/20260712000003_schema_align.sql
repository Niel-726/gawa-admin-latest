-- ============================================================================
-- Migration 003: Schema Alignment — New Tables & Missing Columns
-- Creates tables and columns defined in the ERD that are missing from the DB.
-- Safe to run multiple times (uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
-- ============================================================================
-- Usage: Execute in Supabase SQL Editor (Dashboard > SQL Editor)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. roles
-- ---------------------------------------------------------------------------
create table if not exists public.roles (
  role_id    uuid primary key default uuid_generate_v4(),
  role_name  text not null unique,
  created_at timestamptz not null default now()
);

create index if not exists idx_roles_name on public.roles(role_name);

alter table public.roles enable row level security;
create policy "Staff can read roles"
  on public.roles for select
  using (public.is_staff());
create policy "Staff can manage roles"
  on public.roles for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 2. user_roles
-- ---------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_role_id uuid primary key default uuid_generate_v4(),
  user_id      uuid not null references public.profiles(id),
  role_id      uuid not null references public.roles(role_id),
  created_at   timestamptz not null default now()
);

create index if not exists idx_user_roles_user on public.user_roles(user_id);
create index if not exists idx_user_roles_role on public.user_roles(role_id);

alter table public.user_roles enable row level security;
create policy "Staff can read user roles"
  on public.user_roles for select
  using (public.is_staff());
create policy "Staff can manage user roles"
  on public.user_roles for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 3. skills
-- ---------------------------------------------------------------------------
create table if not exists public.skills (
  skill_id    uuid primary key default uuid_generate_v4(),
  skill_name  text not null unique,
  created_at  timestamptz not null default now()
);

create index if not exists idx_skills_name on public.skills(skill_name);

alter table public.skills enable row level security;
create policy "Staff can read skills"
  on public.skills for select
  using (public.is_staff());
create policy "Staff can manage skills"
  on public.skills for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 4. user_skills
-- ---------------------------------------------------------------------------
create table if not exists public.user_skills (
  user_skill_id uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references public.profiles(id),
  skill_id      uuid not null references public.skills(skill_id),
  created_at    timestamptz not null default now()
);

create index if not exists idx_user_skills_user  on public.user_skills(user_id);
create index if not exists idx_user_skills_skill on public.user_skills(skill_id);

alter table public.user_skills enable row level security;
create policy "Staff can read user skills"
  on public.user_skills for select
  using (public.is_staff());
create policy "Staff can manage user skills"
  on public.user_skills for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 5. assessments_tests
-- ---------------------------------------------------------------------------
create table if not exists public.assessments_tests (
  test_id               uuid primary key default uuid_generate_v4(),
  skill_id              uuid not null references public.skills(skill_id),
  test_name             text not null,
  total_items           int default 0,
  time_limit            int,
  retake_cooldown_hours int default 24,
  created_at            timestamptz not null default now()
);

create index if not exists idx_assessments_tests_skill on public.assessments_tests(skill_id);

alter table public.assessments_tests enable row level security;
create policy "Staff can read assessments tests"
  on public.assessments_tests for select
  using (public.is_staff());
create policy "Staff can manage assessments tests"
  on public.assessments_tests for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 6. job_skills
-- ---------------------------------------------------------------------------
create table if not exists public.job_skills (
  job_skill_id uuid primary key default uuid_generate_v4(),
  job_id       uuid not null references public.jobs(id),
  skill_id     uuid not null references public.skills(skill_id),
  created_at   timestamptz not null default now()
);

create index if not exists idx_job_skills_job   on public.job_skills(job_id);
create index if not exists idx_job_skills_skill on public.job_skills(skill_id);

alter table public.job_skills enable row level security;
create policy "Staff can read job skills"
  on public.job_skills for select
  using (public.is_staff());
create policy "Staff can manage job skills"
  on public.job_skills for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 7. job_matches
-- ---------------------------------------------------------------------------
create table if not exists public.job_matches (
  job_match_id  uuid primary key default uuid_generate_v4(),
  job_id        uuid not null references public.jobs(id),
  proposal_id   uuid not null references public.proposals(id),
  client_id     uuid not null references public.profiles(id),
  worker_id     uuid not null references public.profiles(id),
  agreed_price  numeric,
  status        text default 'pending',
  matched_at    timestamptz,
  completed_at  timestamptz,
  confirmed_at  timestamptz,
  updated_at    timestamptz default now(),
  created_at    timestamptz not null default now()
);

create index if not exists idx_job_matches_job       on public.job_matches(job_id);
create index if not exists idx_job_matches_proposal  on public.job_matches(proposal_id);
create index if not exists idx_job_matches_client    on public.job_matches(client_id);
create index if not exists idx_job_matches_worker    on public.job_matches(worker_id);
create index if not exists idx_job_matches_status    on public.job_matches(status);

alter table public.job_matches enable row level security;
create policy "Staff can read job matches"
  on public.job_matches for select
  using (public.is_staff());
create policy "Staff can update job matches"
  on public.job_matches for update
  using (public.is_staff());
create policy "Staff can insert job matches"
  on public.job_matches for insert
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- 8. check_ins
-- ---------------------------------------------------------------------------
create table if not exists public.check_ins (
  check_in_id   uuid primary key default uuid_generate_v4(),
  job_match_id  uuid not null references public.job_matches(job_match_id),
  client_id     uuid not null references public.profiles(id),
  worker_id     uuid not null references public.profiles(id),
  location_lat  numeric,
  location_lng  numeric,
  checked_in_at timestamptz default now(),
  created_at    timestamptz not null default now()
);

create index if not exists idx_check_ins_match  on public.check_ins(job_match_id);
create index if not exists idx_check_ins_client on public.check_ins(client_id);
create index if not exists idx_check_ins_worker on public.check_ins(worker_id);

alter table public.check_ins enable row level security;
create policy "Staff can read check ins"
  on public.check_ins for select
  using (public.is_staff());
create policy "Staff can manage check ins"
  on public.check_ins for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 9. job_completion
-- ---------------------------------------------------------------------------
create table if not exists public.job_completion (
  job_completion_id    uuid primary key default uuid_generate_v4(),
  job_match_id         uuid not null references public.job_matches(job_match_id),
  submitted_by         uuid references public.profiles(id),
  message              text,
  supporting_images_url text[],
  requested_at         timestamptz default now(),
  confirmed_at         timestamptz,
  admin_reviewed_at    timestamptz,
  admin_reviewed_by    uuid references public.profiles(id),
  created_at           timestamptz not null default now()
);

create index if not exists idx_job_completion_match on public.job_completion(job_match_id);
create index if not exists idx_job_completion_admin on public.job_completion(admin_reviewed_by);

alter table public.job_completion enable row level security;
create policy "Staff can read job completion"
  on public.job_completion for select
  using (public.is_staff());
create policy "Staff can manage job completion"
  on public.job_completion for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 10. job_payments
-- ---------------------------------------------------------------------------
create table if not exists public.job_payments (
  job_payment_id        uuid primary key default uuid_generate_v4(),
  job_match_id          uuid not null references public.job_matches(job_match_id),
  client_id             uuid not null references public.profiles(id),
  worker_id             uuid not null references public.profiles(id),
  payment_amount        numeric,
  payment_type          text,
  payment_method        text,
  payment_status        text default 'pending',
  payment_requested_at  timestamptz,
  payment_confirmed_at  timestamptz,
  created_at            timestamptz not null default now()
);

create index if not exists idx_job_payments_match  on public.job_payments(job_match_id);
create index if not exists idx_job_payments_client on public.job_payments(client_id);
create index if not exists idx_job_payments_worker on public.job_payments(worker_id);
create index if not exists idx_job_payments_status on public.job_payments(payment_status);

alter table public.job_payments enable row level security;
create policy "Staff can read job payments"
  on public.job_payments for select
  using (public.is_staff());
create policy "Staff can manage job payments"
  on public.job_payments for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 11. listing_skills
-- ---------------------------------------------------------------------------
create table if not exists public.listing_skills (
  listing_skill_id uuid primary key default uuid_generate_v4(),
  listing_id       uuid not null references public.listings(id),
  skill_id         uuid not null references public.skills(skill_id),
  created_at       timestamptz not null default now()
);

create index if not exists idx_listing_skills_listing on public.listing_skills(listing_id);
create index if not exists idx_listing_skills_skill   on public.listing_skills(skill_id);

alter table public.listing_skills enable row level security;
create policy "Staff can read listing skills"
  on public.listing_skills for select
  using (public.is_staff());
create policy "Staff can manage listing skills"
  on public.listing_skills for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 12. rental_requests
-- ---------------------------------------------------------------------------
create table if not exists public.rental_requests (
  rental_request_id uuid primary key default uuid_generate_v4(),
  listing_id         uuid not null references public.listings(id),
  owner_id           uuid not null references public.profiles(id),
  renter_id          uuid not null references public.profiles(id),
  start_date         date,
  end_date           date,
  selected_pricing   text,
  delivery_fee       numeric default 0,
  payment_method     text,
  status             text default 'pending',
  approved_at        timestamptz,
  updated_at         timestamptz default now(),
  created_at         timestamptz not null default now()
);

create index if not exists idx_rental_requests_listing on public.rental_requests(listing_id);
create index if not exists idx_rental_requests_owner   on public.rental_requests(owner_id);
create index if not exists idx_rental_requests_renter  on public.rental_requests(renter_id);
create index if not exists idx_rental_requests_status  on public.rental_requests(status);

alter table public.rental_requests enable row level security;
create policy "Staff can read rental requests"
  on public.rental_requests for select
  using (public.is_staff());
create policy "Staff can manage rental requests"
  on public.rental_requests for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 13. return_records
-- ---------------------------------------------------------------------------
create table if not exists public.return_records (
  return_id             uuid primary key default uuid_generate_v4(),
  rental_id             uuid not null references public.rentals(id),
  renter_id             uuid not null references public.profiles(id),
  item_condition        text,
  supporting_images_url text[],
  returned_at           timestamptz default now(),
  confirmed_at          timestamptz,
  created_at            timestamptz not null default now()
);

create index if not exists idx_return_records_rental  on public.return_records(rental_id);
create index if not exists idx_return_records_renter  on public.return_records(renter_id);

alter table public.return_records enable row level security;
create policy "Staff can read return records"
  on public.return_records for select
  using (public.is_staff());
create policy "Staff can manage return records"
  on public.return_records for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 14. rental_payments
-- ---------------------------------------------------------------------------
create table if not exists public.rental_payments (
  rental_payment_id   uuid primary key default uuid_generate_v4(),
  rental_id           uuid not null references public.rentals(id),
  client_id           uuid not null references public.profiles(id),
  owner_id            uuid not null references public.profiles(id),
  payment_amount      numeric,
  payment_type        text,
  payment_method      text,
  payment_status      text default 'pending',
  payment_requested_at timestamptz,
  payment_confirmed_at timestamptz,
  created_at          timestamptz not null default now()
);

create index if not exists idx_rental_payments_rental on public.rental_payments(rental_id);
create index if not exists idx_rental_payments_client on public.rental_payments(client_id);
create index if not exists idx_rental_payments_owner  on public.rental_payments(owner_id);
create index if not exists idx_rental_payments_status on public.rental_payments(payment_status);

alter table public.rental_payments enable row level security;
create policy "Staff can read rental payments"
  on public.rental_payments for select
  using (public.is_staff());
create policy "Staff can manage rental payments"
  on public.rental_payments for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 15. security_deposits
-- ---------------------------------------------------------------------------
create table if not exists public.security_deposits (
  security_deposit_id uuid primary key default uuid_generate_v4(),
  rental_request_id   uuid not null references public.rental_requests(rental_request_id),
  payer_id            uuid not null references public.profiles(id),
  amount              numeric not null default 0,
  status              text default 'held',
  payment_method      text,
  paid_at             timestamptz,
  released_at         timestamptz,
  released_to         uuid references public.profiles(id),
  created_at          timestamptz not null default now()
);

create index if not exists idx_security_deposits_request on public.security_deposits(rental_request_id);
create index if not exists idx_security_deposits_payer   on public.security_deposits(payer_id);
create index if not exists idx_security_deposits_status  on public.security_deposits(status);

alter table public.security_deposits enable row level security;
create policy "Staff can read security deposits"
  on public.security_deposits for select
  using (public.is_staff());
create policy "Staff can manage security deposits"
  on public.security_deposits for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 16. wallets
-- ---------------------------------------------------------------------------
create table if not exists public.wallets (
  wallet_id  uuid primary key default uuid_generate_v4(),
  user_id    uuid not null unique references public.profiles(id),
  balance    numeric default 0,
  updated_at timestamptz default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_wallets_user on public.wallets(user_id);

alter table public.wallets enable row level security;
create policy "Staff can read wallets"
  on public.wallets for select
  using (public.is_staff());
create policy "Staff can manage wallets"
  on public.wallets for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 17. client_profile
-- ---------------------------------------------------------------------------
create table if not exists public.client_profile (
  client_profile_id uuid primary key default uuid_generate_v4(),
  user_id           uuid not null references public.profiles(id),
  following          int default 0,
  followers          int default 0,
  created_at         timestamptz not null default now()
);

create index if not exists idx_client_profile_user on public.client_profile(user_id);

alter table public.client_profile enable row level security;
create policy "Staff can read client profile"
  on public.client_profile for select
  using (public.is_staff());
create policy "Staff can manage client profile"
  on public.client_profile for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 18. talent_profile
-- ---------------------------------------------------------------------------
create table if not exists public.talent_profile (
  talent_profile_id uuid primary key default uuid_generate_v4(),
  user_id           uuid not null references public.profiles(id),
  following          int default 0,
  followers          int default 0,
  completed_jobs     int default 0,
  average_rating     numeric default 0,
  created_at         timestamptz not null default now()
);

create index if not exists idx_talent_profile_user on public.talent_profile(user_id);

alter table public.talent_profile enable row level security;
create policy "Staff can read talent profile"
  on public.talent_profile for select
  using (public.is_staff());
create policy "Staff can manage talent profile"
  on public.talent_profile for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 19. contractor_profile
-- ---------------------------------------------------------------------------
create table if not exists public.contractor_profile (
  contractor_profile_id uuid primary key default uuid_generate_v4(),
  user_id               uuid not null references public.profiles(id),
  following              int default 0,
  followers              int default 0,
  completed_jobs         int default 0,
  average_rating         numeric default 0,
  created_at             timestamptz not null default now()
);

create index if not exists idx_contractor_profile_user on public.contractor_profile(user_id);

alter table public.contractor_profile enable row level security;
create policy "Staff can read contractor profile"
  on public.contractor_profile for select
  using (public.is_staff());
create policy "Staff can manage contractor profile"
  on public.contractor_profile for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 20. equipment_owner_profile
-- ---------------------------------------------------------------------------
create table if not exists public.equipment_owner_profile (
  owner_profile_id  uuid primary key default uuid_generate_v4(),
  user_id           uuid not null references public.profiles(id),
  following          int default 0,
  followers          int default 0,
  average_rating     numeric default 0,
  created_at         timestamptz not null default now()
);

create index if not exists idx_equipment_owner_profile_user on public.equipment_owner_profile(user_id);

alter table public.equipment_owner_profile enable row level security;
create policy "Staff can read equipment owner profile"
  on public.equipment_owner_profile for select
  using (public.is_staff());
create policy "Staff can manage equipment owner profile"
  on public.equipment_owner_profile for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- 21. milestones
-- ---------------------------------------------------------------------------
create table if not exists public.milestones (
  milestone_id     uuid primary key default uuid_generate_v4(),
  job_match_id     uuid not null references public.job_matches(job_match_id),
  proposal_id      uuid not null references public.proposals(id),
  milestone_label  text,
  milestone_order  int default 0,
  milestone_status text default 'pending',
  due_date         date,
  completed_at     timestamptz,
  updated_at       timestamptz default now(),
  created_at       timestamptz not null default now()
);

create index if not exists idx_milestones_job_match on public.milestones(job_match_id);
create index if not exists idx_milestones_proposal  on public.milestones(proposal_id);
create index if not exists idx_milestones_status    on public.milestones(milestone_status);

alter table public.milestones enable row level security;
create policy "Staff can read milestones"
  on public.milestones for select
  using (public.is_staff());
create policy "Staff can manage milestones"
  on public.milestones for all
  using (public.is_staff());


-- ============================================================================
-- MISSING COLUMNS ON EXISTING TABLES
-- ============================================================================

-- ---------------------------------------------------------------------------
-- transactions: wallet link & reference tracking
-- ---------------------------------------------------------------------------
alter table public.transactions add column if not exists wallet_id      uuid references public.wallets(wallet_id);
alter table public.transactions add column if not exists direction       text;
alter table public.transactions add column if not exists reference_id    uuid;
alter table public.transactions add column if not exists reference_type  text;
alter table public.transactions add column if not exists running_balance numeric;

-- ---------------------------------------------------------------------------
-- trust_ledger: rental & deposit reference tracking
-- ---------------------------------------------------------------------------
alter table public.trust_ledger add column if not exists rental_payment_id   uuid references public.rental_payments(rental_payment_id);
alter table public.trust_ledger add column if not exists security_deposit_id uuid references public.security_deposits(security_deposit_id);
alter table public.trust_ledger add column if not exists direction           text;
alter table public.trust_ledger add column if not exists running_balance     numeric;

-- ---------------------------------------------------------------------------
-- notifications: polymorphic reference & body
-- ---------------------------------------------------------------------------
alter table public.notifications add column if not exists reference_id   uuid;
alter table public.notifications add column if not exists reference_type text;
alter table public.notifications add column if not exists body           text;

-- ---------------------------------------------------------------------------
-- questions: link to assessments_tests
-- ---------------------------------------------------------------------------
alter table public.questions add column if not exists test_id uuid references public.assessments_tests(test_id);

create index if not exists idx_questions_test on public.questions(test_id);

-- ---------------------------------------------------------------------------
-- job_tasks: milestone fields
-- ---------------------------------------------------------------------------
alter table public.job_tasks add column if not exists milestone_order  int default 0;
alter table public.job_tasks add column if not exists milestone_status text default 'pending';
alter table public.job_tasks add column if not exists due_date        date;

-- ---------------------------------------------------------------------------
-- assessments: retake enforcement fields
-- ---------------------------------------------------------------------------
alter table public.assessments add column if not exists is_passed     boolean default false;
alter table public.assessments add column if not exists last_taken_at timestamptz;
