-- ============================================================================
-- GAWA Admin — Supabase Database Schema
-- Regenerated to reflect final state after all migrations (001–006).
-- Execute this in the Supabase SQL Editor (Dashboard > SQL Editor)
-- to bootstrap a fresh database.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";


-- ============================================================================
-- TABLES
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Profiles
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                    uuid primary key references auth.users(id) on delete cascade,
  display_id            text,
  name                  text not null,
  email                 text not null unique,
  phone                 text,
  role                  text check (role in ('admin','customer_support','client','talent','contractor','equipment_owner')),
  status                text not null default 'verified' check (status in ('verified','unverified','flagged','suspended','archived')),
  verified              boolean not null default false,
  location              text,
  bio                   text,
  hourly_rate           numeric(10,2),
  availability          text check (availability in ('available','busy')) default 'available',
  portfolio_items       jsonb default '[]'::jsonb,
  rating                numeric(3,2) default 0 check (rating >= 0 and rating <= 5),
  total_jobs            integer default 0,
  galaw_points          integer default 0,
  flags                 integer default 0,
  suspended_until       timestamptz,
  suspension_reason     text,
  avatar_url            text,
  escalated_to_deletion boolean not null default false,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Entity Notes (polymorphic admin notes on any entity)
-- ---------------------------------------------------------------------------
create table if not exists public.entity_notes (
  id           uuid primary key default uuid_generate_v4(),
  entity_type  text not null check (entity_type in ('job', 'dispute', 'appeal', 'user', 'proposal')),
  entity_id    uuid not null,
  content      text not null,
  author_id    uuid references public.profiles(id),
  author_name  text not null default 'Admin',
  created_at   timestamptz not null default now()
);

create index if not exists idx_entity_notes_entity on public.entity_notes(entity_type, entity_id);

-- ---------------------------------------------------------------------------
-- 3. User Notes (admin notes on users only)
-- ---------------------------------------------------------------------------
create table if not exists public.user_notes (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  content    text not null,
  author_id  uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. User Incidents
-- ---------------------------------------------------------------------------
create table if not exists public.user_incidents (
  id               uuid primary key default uuid_generate_v4(),
  type             text not null check (type in ('violation','fraud','damage','abuse','other')),
  severity         text not null check (severity in ('low','medium','high','critical')),
  status           text not null default 'open' check (status in ('open','investigating','resolved','dismissed')),
  module           text not null,
  title            text not null,
  description      text,
  reporter         text,
  reporter_id      uuid references public.profiles(id),
  respondent_name  text,
  respondent_id    uuid references public.profiles(id),
  assigned_to      uuid references public.profiles(id),
  resolution       text,
  resolved_at      timestamptz,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 5. Roles
-- ---------------------------------------------------------------------------
create table if not exists public.roles (
  role_id    uuid primary key default uuid_generate_v4(),
  role_name  text not null unique,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. User Roles
-- ---------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_role_id uuid primary key default uuid_generate_v4(),
  user_id      uuid not null references public.profiles(id),
  role_id      uuid not null references public.roles(role_id),
  created_at   timestamptz not null default now(),
  unique (user_id, role_id)
);

-- ---------------------------------------------------------------------------
-- 7. Role Profiles
-- ---------------------------------------------------------------------------
create table if not exists public.role_profiles (
  profile_id      uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references public.profiles(id),
  role_type       text not null check (role_type in ('client','talent','contractor','equipment_owner')),
  following       int default 0,
  followers       int default 0,
  completed_jobs  int default 0,
  average_rating  numeric default 0,
  meta            jsonb default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  unique (user_id, role_type)
);

-- ---------------------------------------------------------------------------
-- 8. Categories
-- ---------------------------------------------------------------------------
create table if not exists public.categories (
  id            uuid primary key default uuid_generate_v4(),
  name          text not null unique,
  description   text,
  job_count     integer default 0,
  listing_count integer default 0,
  is_active     boolean not null default true
);

-- ---------------------------------------------------------------------------
-- 9. Skills
-- ---------------------------------------------------------------------------
create table if not exists public.skills (
  skill_id    uuid primary key default uuid_generate_v4(),
  skill_name  text not null unique,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 10. Entity Skills (polymorphic junction — replaces user_skills, job_skills, listing_skills)
-- ---------------------------------------------------------------------------
create table if not exists public.entity_skills (
  entity_skill_id uuid primary key default gen_random_uuid(),
  entity_id       uuid not null,
  entity_type     text not null check (entity_type in ('profile', 'job', 'listing')),
  skill_id        uuid not null references public.skills(skill_id),
  created_at      timestamptz not null default now(),
  unique (entity_id, entity_type, skill_id)
);

-- ---------------------------------------------------------------------------
-- 11. Jobs
-- ---------------------------------------------------------------------------
create table if not exists public.jobs (
  id              uuid primary key default uuid_generate_v4(),
  display_id      text,
  title           text not null,
  type            text not null check (type in ('task-based','contractor-based')),
  description     text,
  status          text not null default 'active' check (status in ('active','finished','flagged','cancelled','escalated')),
  client_id       uuid not null references public.profiles(id),
  budget          numeric(10,2),
  location        text,
  category_id     uuid references public.categories(id),
  deadline        timestamptz,
  proposal_count  integer default 0,
  flags           integer default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 12. Proposals
-- ---------------------------------------------------------------------------
create table if not exists public.proposals (
  id                  uuid primary key default uuid_generate_v4(),
  job_id              uuid not null references public.jobs(id) on delete cascade,
  talent_id           uuid not null references public.profiles(id),
  amount              numeric(10,2) not null,
  status              text not null default 'pending' check (status in ('pending','accepted','rejected','withdrawn')),
  description         text,
  cover_letter        text,
  galaw_points_used   integer default 0,
  completion_status   text check (completion_status in ('in_progress','completed','verified')),
  proof_of_completion text,
  completed_at        timestamptz,
  client_responded_at timestamptz,
  submitted_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 13. Job Matches
-- ---------------------------------------------------------------------------
create table if not exists public.job_matches (
  job_match_id  uuid primary key default uuid_generate_v4(),
  job_id        uuid not null references public.jobs(id),
  proposal_id   uuid not null references public.proposals(id) unique,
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

-- ---------------------------------------------------------------------------
-- 14. Check Ins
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

-- ---------------------------------------------------------------------------
-- 15. Job Completion
-- ---------------------------------------------------------------------------
create table if not exists public.job_completion (
  job_completion_id     uuid primary key default uuid_generate_v4(),
  job_match_id          uuid not null references public.job_matches(job_match_id),
  submitted_by          uuid references public.profiles(id),
  message               text,
  supporting_images_url text[],
  requested_at          timestamptz default now(),
  confirmed_at          timestamptz,
  admin_reviewed_at     timestamptz,
  admin_reviewed_by     uuid references public.profiles(id),
  created_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 16. Job Payments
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

-- ---------------------------------------------------------------------------
-- 17. Milestones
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

-- ---------------------------------------------------------------------------
-- 18. Listings (equipment rentals)
-- ---------------------------------------------------------------------------
create table if not exists public.listings (
  id            uuid primary key default uuid_generate_v4(),
  display_id    text,
  title         text not null,
  category_id   uuid references public.categories(id),
  owner_id      uuid not null references public.profiles(id),
  daily_rate    numeric(10,2),
  weekly_rate   numeric(10,2),
  status        text not null default 'published' check (status in ('published','flagged','unpublished')),
  location      text,
  description   text,
  images        text[] default '{}',
  rental_count  integer default 0,
  flags         integer default 0,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 19. Rental Requests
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

-- ---------------------------------------------------------------------------
-- 20. Rentals
-- ---------------------------------------------------------------------------
create table if not exists public.rentals (
  id              uuid primary key default uuid_generate_v4(),
  display_id      text,
  listing_id      uuid not null references public.listings(id),
  renter_id       uuid not null references public.profiles(id),
  owner_id        uuid not null references public.profiles(id),
  start_date      timestamptz not null,
  end_date        timestamptz not null,
  total_amount    numeric(10,2),
  status          text not null default 'pending' check (status in ('pending','active','completed','cancelled')),
  deposit_amount  numeric(10,2) default 0,
  deposit_status  text default 'held' check (deposit_status in ('held','returned','deducted')),
  damage_report   text,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 21. Return Records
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

-- ---------------------------------------------------------------------------
-- 22. Rental Payments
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

-- ---------------------------------------------------------------------------
-- 23. Security Deposits
-- ---------------------------------------------------------------------------
create table if not exists public.security_deposits (
  security_deposit_id uuid primary key default uuid_generate_v4(),
  rental_request_id    uuid not null references public.rental_requests(rental_request_id),
  payer_id             uuid not null references public.profiles(id),
  amount               numeric not null default 0,
  status               text default 'held',
  payment_method       text,
  paid_at              timestamptz,
  released_at          timestamptz,
  released_to          uuid references public.profiles(id),
  created_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 24. Wallets
-- ---------------------------------------------------------------------------
create table if not exists public.wallets (
  wallet_id  uuid primary key default uuid_generate_v4(),
  user_id    uuid not null unique references public.profiles(id),
  balance    numeric default 0,
  updated_at timestamptz default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 25. Transactions
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id               uuid primary key default uuid_generate_v4(),
  type             text not null check (type in ('job_payment','rental_payment','deposit','refund','payout','galaw_purchase','fee')),
  amount           numeric(10,2) not null,
  status           text not null check (status in ('pending','completed','failed','escrow','held','cancelled')),
  payment_method   text check (payment_method in ('gcash','bank_transfer','card','wallet')),
  reference        text,
  user_id          uuid not null references public.profiles(id),
  wallet_id        uuid references public.wallets(wallet_id),
  related_id       uuid,
  related_type     text check (related_type in ('job', 'rental', 'galaw_pack')),
  direction        text,
  reference_id     uuid,
  reference_type   text,
  running_balance  numeric,
  description      text,
  fee              numeric(10,2) default 0,
  net_amount       numeric(10,2),
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 26. Trust Ledger
-- ---------------------------------------------------------------------------
create table if not exists public.trust_ledger (
  id                  uuid primary key default uuid_generate_v4(),
  transaction_id      uuid references public.transactions(id),
  user_id             uuid not null references public.profiles(id),
  type                text not null,
  amount              numeric(10,2) not null,
  balance             numeric(10,2) not null,
  status              text default 'pending',
  release_date        timestamptz,
  release_condition   text,
  notes               text,
  rental_payment_id   uuid references public.rental_payments(rental_payment_id),
  security_deposit_id uuid references public.security_deposits(security_deposit_id),
  direction           text,
  running_balance     numeric,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Add FK: proposals → job_completion (deferred due to circular dependency)
-- ---------------------------------------------------------------------------
alter table public.proposals add column if not exists job_completion_id uuid references public.job_completion(job_completion_id);

-- ---------------------------------------------------------------------------
-- 27. Fee Configurations
-- ---------------------------------------------------------------------------
create table if not exists public.fee_configs (
  id                   uuid primary key default uuid_generate_v4(),
  name                 text not null,
  proposal_gp_cost     integer not null default 50,
  platform_fee_percent numeric(5,2) not null default 2.5,
  gp_conversion_rate   numeric(5,2) not null default 1.0,
  listing_fee          numeric(10,2) default 0,
  rental_commission    numeric(5,2) default 10,
  is_active            boolean not null default false,
  updated_by           uuid references public.profiles(id),
  created_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 28. App Settings
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  id         uuid primary key default uuid_generate_v4(),
  key        text not null unique,
  value      jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 29. Galaw Points Packs
-- ---------------------------------------------------------------------------
create table if not exists public.galaw_points_packs (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  points      integer not null,
  price       numeric(10,2) not null,
  description text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 30. Galaw Points Transactions
-- ---------------------------------------------------------------------------
create table if not exists public.galaw_points_transactions (
  id          uuid primary key default uuid_generate_v4(),
  user_id     uuid not null references public.profiles(id),
  type        text not null check (type in ('purchase','consumed','issued','deducted')),
  points      integer not null,
  amount      numeric(10,2),
  pack_id     uuid references public.galaw_points_packs(id),
  job_id      uuid references public.jobs(id),
  admin_id    uuid references public.profiles(id),
  description text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 31. Verifications
-- ---------------------------------------------------------------------------
create table if not exists public.verifications (
  id           uuid primary key default uuid_generate_v4(),
  user_id      uuid not null references public.profiles(id),
  type         text not null check (type in ('government_id','professional_license','business_permit','barangay_clearance')),
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  documents    text[] default '{}',
  reviewer_id  uuid references public.profiles(id),
  remarks      text,
  submitted_at timestamptz not null default now(),
  reviewed_at  timestamptz
);

-- ---------------------------------------------------------------------------
-- 32. Disputes
-- ---------------------------------------------------------------------------
create table if not exists public.disputes (
  id              uuid primary key default uuid_generate_v4(),
  type            text not null check (type in ('job_dispute','damage_report','fraud_report','abuse_report','report')),
  title           text not null,
  description     text,
  severity        text not null check (severity in ('low','medium','high','critical')),
  status          text not null default 'pending' check (status in ('pending','under-review','resolved','dismissed')),
  reporter_id     uuid not null references public.profiles(id),
  respondent_id   uuid references public.profiles(id),
  related_id      uuid,
  related_type    text check (related_type in ('job', 'rental')),
  assigned_to     uuid references public.profiles(id),
  evidence        text[],
  timeline        jsonb default '[]',
  resolution      text,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  notes           text
);

-- ---------------------------------------------------------------------------
-- 33. Reports
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id              uuid primary key default uuid_generate_v4(),
  type            text not null check (type in ('content_report','user_report')),
  reporter_id     uuid not null references public.profiles(id),
  target_type     text not null check (target_type in ('job', 'user', 'listing')),
  target_id       uuid not null,
  title           text not null,
  description     text,
  severity        text not null check (severity in ('low','medium','high','critical')),
  status          text not null default 'pending' check (status in ('pending','under-review','resolved')),
  decision        text check (decision in ('keep','remove','warn')),
  decision_notes  text,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 34. Appeals
-- ---------------------------------------------------------------------------
create table if not exists public.appeals (
  id                      uuid primary key default uuid_generate_v4(),
  user_id                 uuid not null references public.profiles(id),
  status                  text not null default 'pending' check (status in ('pending','forwarded','decided')),
  suspension_reason       text not null,
  support_recommendation  text check (support_recommendation in ('reinstate','uphold')),
  support_notes           text,
  decision                text check (decision in ('reinstate','uphold')),
  decision_notes          text,
  decided_at              timestamptz,
  filed_at                timestamptz not null default now(),
  timeline                jsonb default '[]',
  notes                   text
);

-- ---------------------------------------------------------------------------
-- 35. Reviews
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id          uuid primary key default uuid_generate_v4(),
  reviewer_id uuid not null references public.profiles(id),
  target_id   uuid not null,
  target_type text not null check (target_type in ('talent','equipment_owner','contractor','client')),
  rating      integer not null check (rating >= 1 and rating <= 5),
  text        text,
  status      text not null default 'published' check (status in ('published','flagged','hidden')),
  flags       integer default 0,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 36. Conversations
-- ---------------------------------------------------------------------------
create table if not exists public.conversations (
  id              uuid primary key default uuid_generate_v4(),
  last_message    text,
  last_message_at timestamptz,
  unread          boolean default false,
  created_at      timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id),
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id              uuid primary key default uuid_generate_v4(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id),
  text            text not null,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 37. Assessments Tests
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

-- ---------------------------------------------------------------------------
-- 38. Assessment Questions
-- ---------------------------------------------------------------------------
create table if not exists public.questions (
  id             uuid primary key default uuid_generate_v4(),
  category_id    uuid not null references public.categories(id),
  test_id        uuid references public.assessments_tests(test_id),
  text           text not null,
  type           text not null default 'multiple_choice' check (type in ('multiple_choice','true_false','essay')),
  options        text[] default '{}',
  correct_answer text,
  points         integer not null default 5,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 39. Assessments
-- ---------------------------------------------------------------------------
create table if not exists public.assessments (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references public.profiles(id),
  category_id   uuid not null references public.categories(id),
  status        text not null default 'in_progress' check (status in ('in_progress','completed','graded')),
  score         integer default 0,
  total_points  integer not null default 0,
  is_passed     boolean default false,
  last_taken_at timestamptz,
  started_at    timestamptz not null default now(),
  completed_at  timestamptz,
  graded_by     uuid references public.profiles(id),
  graded_at     timestamptz
);

create table if not exists public.assessment_responses (
  id            uuid primary key default uuid_generate_v4(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  question_id   uuid not null references public.questions(id),
  answer        text not null,
  is_correct    boolean,
  score         integer default 0,
  unique (assessment_id, question_id)
);

-- ---------------------------------------------------------------------------
-- 40. Assessment Attempts
-- ---------------------------------------------------------------------------
create table if not exists public.assessment_attempts (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references public.profiles(id),
  assessment_id   uuid not null references public.assessments(id),
  attempted_at    timestamptz not null default now(),
  score           integer not null default 0,
  total_points    integer not null default 0,
  result          text not null check (result in ('passed','failed')),
  is_retake       boolean not null default false,
  created_at      timestamptz not null default now(),
  unique (user_id, assessment_id, attempted_at)
);

-- ---------------------------------------------------------------------------
-- 41. Assessment Retake Overrides
-- ---------------------------------------------------------------------------
create table if not exists public.assessment_retake_overrides (
  id              uuid primary key default uuid_generate_v4(),
  user_id         uuid not null references public.profiles(id),
  assessment_id   uuid references public.assessments(id),
  granted_by      uuid not null references public.profiles(id),
  reason          text not null,
  expires_at      timestamptz not null,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 42. Incident Logs (admin audit trail)
-- ---------------------------------------------------------------------------
create table if not exists public.incident_logs (
  id          uuid primary key default uuid_generate_v4(),
  agent_id    uuid not null references public.profiles(id),
  agent_name  text not null,
  action      text not null,
  module      text not null,
  target_id   text,
  target_type text,
  description text,
  ip_address  text,
  user_agent  text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 43. Notifications (admin-facing alerts)
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id             uuid primary key default uuid_generate_v4(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  type           text not null,
  title          text not null,
  description    text,
  link           text,
  read           boolean not null default false,
  actor_name     text not null default 'System',
  reference_id   uuid,
  reference_type text check (reference_type in ('job', 'dispute', 'appeal', 'proposal')),
  body           text,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 44. Job Tasks (milestones for job completion tracking)
-- ---------------------------------------------------------------------------
create table if not exists public.job_tasks (
  id          uuid primary key default uuid_generate_v4(),
  job_id      uuid not null references public.jobs(id) on delete cascade,
  name        text not null,
  status      text not null default 'pending' check (status in ('pending','in_progress','completed','disputed')),
  milestone   text,
  amount      numeric(10,2),
  deadline    timestamptz,
  proof_files text[],
  milestone_id uuid references public.milestones(milestone_id),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Indexes for tables with RLS (created inline for self-contained tables above)
-- ---------------------------------------------------------------------------
create index if not exists idx_user_notes_user        on public.user_notes(user_id);
create index if not exists idx_roles_name             on public.roles(role_name);
create index if not exists idx_user_roles_user        on public.user_roles(user_id);
create index if not exists idx_user_roles_role        on public.user_roles(role_id);
create index if not exists idx_role_profiles_user     on public.role_profiles(user_id);
create index if not exists idx_role_profiles_role_type on public.role_profiles(role_type);
create index if not exists idx_skills_name            on public.skills(skill_name);
create index if not exists idx_entity_skills_entity   on public.entity_skills(entity_id, entity_type);
create index if not exists idx_entity_skills_skill    on public.entity_skills(skill_id);
create index if not exists idx_job_matches_job        on public.job_matches(job_id);
create index if not exists idx_job_matches_proposal   on public.job_matches(proposal_id);
create index if not exists idx_job_matches_client     on public.job_matches(client_id);
create index if not exists idx_job_matches_worker     on public.job_matches(worker_id);
create index if not exists idx_job_matches_status     on public.job_matches(status);
create index if not exists idx_check_ins_match        on public.check_ins(job_match_id);
create index if not exists idx_check_ins_client       on public.check_ins(client_id);
create index if not exists idx_check_ins_worker       on public.check_ins(worker_id);
create index if not exists idx_job_completion_match   on public.job_completion(job_match_id);
create index if not exists idx_job_completion_admin   on public.job_completion(admin_reviewed_by);
create index if not exists idx_job_payments_match     on public.job_payments(job_match_id);
create index if not exists idx_job_payments_client    on public.job_payments(client_id);
create index if not exists idx_job_payments_worker    on public.job_payments(worker_id);
create index if not exists idx_job_payments_status    on public.job_payments(payment_status);
create index if not exists idx_listings_owner         on public.listings(owner_id);
create index if not exists idx_listings_status        on public.listings(status);
create index if not exists idx_rental_requests_listing on public.rental_requests(listing_id);
create index if not exists idx_rental_requests_owner  on public.rental_requests(owner_id);
create index if not exists idx_rental_requests_renter on public.rental_requests(renter_id);
create index if not exists idx_rental_requests_status on public.rental_requests(status);
create index if not exists idx_rentals_listing        on public.rentals(listing_id);
create index if not exists idx_rentals_renter         on public.rentals(renter_id);
create index if not exists idx_rentals_status         on public.rentals(status);
create index if not exists idx_return_records_rental  on public.return_records(rental_id);
create index if not exists idx_return_records_renter  on public.return_records(renter_id);
create index if not exists idx_rental_payments_rental on public.rental_payments(rental_id);
create index if not exists idx_rental_payments_client on public.rental_payments(client_id);
create index if not exists idx_rental_payments_owner  on public.rental_payments(owner_id);
create index if not exists idx_rental_payments_status on public.rental_payments(payment_status);
create index if not exists idx_security_deposits_request on public.security_deposits(rental_request_id);
create index if not exists idx_security_deposits_payer   on public.security_deposits(payer_id);
create index if not exists idx_security_deposits_status  on public.security_deposits(status);
create index if not exists idx_wallets_user            on public.wallets(user_id);
create index if not exists idx_profiles_email          on public.profiles(email);
create index if not exists idx_profiles_role           on public.profiles(role);
create index if not exists idx_profiles_status         on public.profiles(status);
create index if not exists idx_jobs_status             on public.jobs(status);
create index if not exists idx_jobs_client             on public.jobs(client_id);
create index if not exists idx_jobs_category           on public.jobs(category_id);
create index if not exists idx_proposals_job           on public.proposals(job_id);
create index if not exists idx_proposals_talent        on public.proposals(talent_id);
create index if not exists idx_proposals_status        on public.proposals(status);
create index if not exists idx_proposals_job_completion on public.proposals(job_completion_id);
create index if not exists idx_transactions_user       on public.transactions(user_id);
create index if not exists idx_transactions_type       on public.transactions(type);
create index if not exists idx_transactions_status     on public.transactions(status);
create index if not exists idx_transactions_related    on public.transactions(related_id, related_type);
create index if not exists idx_verifications_user      on public.verifications(user_id);
create index if not exists idx_verifications_status    on public.verifications(status);
create index if not exists idx_disputes_status         on public.disputes(status);
create index if not exists idx_disputes_assigned       on public.disputes(assigned_to);
create index if not exists idx_reports_status          on public.reports(status);
create index if not exists idx_appeals_status          on public.appeals(status);
create index if not exists idx_reviews_target          on public.reviews(target_id, target_type);
create index if not exists idx_reviews_status          on public.reviews(status);
create index if not exists idx_messages_conversation   on public.messages(conversation_id);
create index if not exists idx_conv_participants_user  on public.conversation_participants(user_id);
create index if not exists idx_conv_participants_conv  on public.conversation_participants(conversation_id);
create index if not exists idx_assessments_user        on public.assessments(user_id);
create index if not exists idx_assessments_category    on public.assessments(category_id);
create index if not exists idx_assessments_status      on public.assessments(status);
create index if not exists idx_questions_category      on public.questions(category_id);
create index if not exists idx_questions_test          on public.questions(test_id);
create index if not exists idx_galaw_txns_user         on public.galaw_points_transactions(user_id);
create index if not exists idx_galaw_txns_type         on public.galaw_points_transactions(type);
create index if not exists idx_incident_logs_agent     on public.incident_logs(agent_id);
create index if not exists idx_incident_logs_module    on public.incident_logs(module);
create index if not exists idx_incident_logs_action    on public.incident_logs(action);
create index if not exists idx_user_incidents_status   on public.user_incidents(status);
create index if not exists idx_assessment_attempts_user       on public.assessment_attempts(user_id);
create index if not exists idx_assessment_attempts_assessment on public.assessment_attempts(assessment_id);
create index if not exists idx_assessment_attempts_attempted  on public.assessment_attempts(attempted_at);
create index if not exists idx_retake_overrides_user          on public.assessment_retake_overrides(user_id);
create index if not exists idx_retake_overrides_expiry        on public.assessment_retake_overrides(expires_at);
create index if not exists idx_assessments_tests_skill        on public.assessments_tests(skill_id);
create index if not exists idx_notifications_read             on public.notifications(read);
create index if not exists idx_notifications_created          on public.notifications(created_at desc);
create index if not exists idx_job_tasks_job                  on public.job_tasks(job_id);
create index if not exists idx_job_tasks_status               on public.job_tasks(status);
create index if not exists idx_job_tasks_milestone            on public.job_tasks(milestone_id);


-- ============================================================================
-- TRIGGER FUNCTIONS
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Sync: profiles.role → user_roles
-- ---------------------------------------------------------------------------
create or replace function public.sync_profiles_role_to_user_roles()
returns trigger as $$
begin
  if new.role is not null then
    insert into public.roles (role_name) values (new.role)
    on conflict (role_name) do nothing;

    insert into public.user_roles (user_id, role_id)
    select new.id, r.role_id
    from public.roles r
    where r.role_name = new.role
    on conflict (user_id, role_id) do nothing;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_profiles_role_to_user_roles on public.profiles;
create trigger trg_sync_profiles_role_to_user_roles
  after insert or update of role on public.profiles
  for each row execute function public.sync_profiles_role_to_user_roles();

-- ---------------------------------------------------------------------------
-- Sync: user_roles → role_profiles
-- ---------------------------------------------------------------------------
create or replace function public.sync_user_roles_to_role_profiles()
returns trigger as $$
declare
  v_role_type text;
begin
  select r.role_name into v_role_type
  from public.roles r
  where r.role_id = new.role_id;

  if v_role_type in ('client', 'talent', 'contractor', 'equipment_owner') then
    insert into public.role_profiles (user_id, role_type)
    values (new.user_id, v_role_type)
    on conflict (user_id, role_type) do nothing;
  end if;

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_user_roles_to_role_profiles on public.user_roles;
create trigger trg_sync_user_roles_to_role_profiles
  after insert on public.user_roles
  for each row execute function public.sync_user_roles_to_role_profiles();

-- ---------------------------------------------------------------------------
-- Sync: incident_logs.agent_name from profiles.name via agent_id
-- ---------------------------------------------------------------------------
create or replace function public.sync_incident_logs_agent_name()
returns trigger as $$
begin
  if new.agent_id is not null then
    select name into new.agent_name
    from public.profiles
    where id = new.agent_id;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_incident_logs_agent_name on public.incident_logs;
create trigger trg_sync_incident_logs_agent_name
  before insert or update of agent_id on public.incident_logs
  for each row execute function public.sync_incident_logs_agent_name();

-- ---------------------------------------------------------------------------
-- Sync: entity_notes.author_name from profiles.name via author_id
-- ---------------------------------------------------------------------------
create or replace function public.sync_entity_notes_author_name()
returns trigger as $$
begin
  if new.author_id is not null then
    select name into new.author_name
    from public.profiles
    where id = new.author_id;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_entity_notes_author_name on public.entity_notes;
create trigger trg_sync_entity_notes_author_name
  before insert or update of author_id on public.entity_notes
  for each row execute function public.sync_entity_notes_author_name();

-- ---------------------------------------------------------------------------
-- Sync: user_incidents.reporter from profiles.name via reporter_id
-- ---------------------------------------------------------------------------
create or replace function public.sync_user_incidents_reporter_name()
returns trigger as $$
begin
  if new.reporter_id is not null then
    select name into new.reporter
    from public.profiles
    where id = new.reporter_id;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_user_incidents_reporter_name on public.user_incidents;
create trigger trg_sync_user_incidents_reporter_name
  before insert or update of reporter_id on public.user_incidents
  for each row execute function public.sync_user_incidents_reporter_name();

-- ---------------------------------------------------------------------------
-- Sync: user_incidents.respondent_name from profiles.name via respondent_id
-- ---------------------------------------------------------------------------
create or replace function public.sync_user_incidents_respondent_name()
returns trigger as $$
begin
  if new.respondent_id is not null then
    select name into new.respondent_name
    from public.profiles
    where id = new.respondent_id;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_user_incidents_respondent_name on public.user_incidents;
create trigger trg_sync_user_incidents_respondent_name
  before insert or update of respondent_id on public.user_incidents
  for each row execute function public.sync_user_incidents_respondent_name();

-- ---------------------------------------------------------------------------
-- Trust Ledger Auto-Sync
-- ---------------------------------------------------------------------------
create or replace function public.sync_trust_ledger()
returns trigger as $$
declare
  trust_type text;
  trust_amount numeric;
  last_balance numeric;
  new_balance numeric;
begin
  if new.type in ('job_payment', 'rental_payment') then
    trust_type := 'payment_in';
    trust_amount := abs(new.amount);
  elsif new.type in ('deposit', 'galaw_purchase') then
    trust_type := 'deposit';
    trust_amount := abs(new.amount);
  elsif new.type = 'payout' then
    trust_type := 'payout';
    trust_amount := -abs(new.amount);
  elsif new.type = 'refund' then
    trust_type := 'refund';
    trust_amount := -abs(new.amount);
  elsif new.type = 'fee' then
    trust_type := 'fee';
    trust_amount := -abs(new.amount);
  else
    return new;
  end if;

  if new.status in ('cancelled', 'failed') then
    if exists (select 1 from public.trust_ledger where transaction_id = new.id) then
      update public.trust_ledger
      set status = new.status, updated_at = now()
      where transaction_id = new.id;
    end if;
    return new;
  end if;

  if exists (select 1 from public.trust_ledger where transaction_id = new.id) then
    if new.status = 'completed' then
      update public.trust_ledger
      set status = 'completed',
          release_date = now(),
          updated_at = now()
      where transaction_id = new.id;
    else
      update public.trust_ledger
      set status = case
        when new.status in ('escrow', 'held') then 'held'
        else new.status
      end,
      updated_at = now()
      where transaction_id = new.id;
    end if;
    return new;
  end if;

  if new.status in ('pending', 'completed', 'escrow', 'held') then
    select coalesce(sum(amount), 0) into last_balance from public.trust_ledger;
    new_balance := last_balance + trust_amount;

    insert into public.trust_ledger (
      transaction_id, user_id, type, amount, balance, status,
      release_condition, notes, created_at, updated_at
    ) values (
      new.id,
      new.user_id,
      trust_type,
      trust_amount,
      new_balance,
      case
        when new.status in ('escrow', 'held') then 'held'
        else new.status
      end,
      case
        when new.type = 'job_payment' and new.status in ('escrow', 'held') then 'job_completion'
        when new.type = 'rental_payment' and new.status in ('escrow', 'held') then 'rental_completion'
        else null
      end,
      'Auto-synced from transaction',
      new.created_at,
      now()
    );
  end if;

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_trust_ledger on public.transactions;
create trigger trg_sync_trust_ledger
  after insert or update on public.transactions
  for each row execute function public.sync_trust_ledger();


-- ============================================================================
-- AUTO-PROFILE TRIGGER
-- Creates a profile row when a new user signs up via Supabase Auth
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email, role, status, verified)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'role', 'client'),
    'verified',
    true
  );
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


-- ============================================================================
-- ROW LEVEL SECURITY
-- Backend uses service_role key (bypasses RLS). Policies are defense-in-depth.
-- ============================================================================

create or replace function public.is_staff()
returns boolean as $$
begin
  return exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('admin', 'customer_support')
  );
end;
$$ language plpgsql stable;

-- Profiles
alter table public.profiles enable row level security;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);
create policy "Staff can view all profiles"
  on public.profiles for select
  using (public.is_staff());
create policy "Staff can update profiles"
  on public.profiles for update
  using (public.is_staff());

-- Entity Notes
alter table public.entity_notes enable row level security;
create policy "Staff can manage entity notes"
  on public.entity_notes for all
  using (public.is_staff());

-- User Notes
alter table public.user_notes enable row level security;
create policy "Staff can manage notes"
  on public.user_notes for all
  using (public.is_staff());

-- User Incidents
alter table public.user_incidents enable row level security;
create policy "Staff can read user incidents"
  on public.user_incidents for select
  using (public.is_staff());
create policy "Staff can update user incidents"
  on public.user_incidents for update
  using (public.is_staff());

-- Roles
alter table public.roles enable row level security;
create policy "Staff can read roles"
  on public.roles for select
  using (public.is_staff());
create policy "Staff can manage roles"
  on public.roles for all
  using (public.is_staff());

-- User Roles
alter table public.user_roles enable row level security;
create policy "Staff can read user roles"
  on public.user_roles for select
  using (public.is_staff());
create policy "Staff can manage user roles"
  on public.user_roles for all
  using (public.is_staff());

-- Role Profiles
alter table public.role_profiles enable row level security;
create policy "Staff can read role profiles"
  on public.role_profiles for select
  using (public.is_staff());
create policy "Staff can manage role profiles"
  on public.role_profiles for all
  using (public.is_staff());

-- Categories
alter table public.categories enable row level security;
create policy "Staff can manage categories"
  on public.categories for all
  using (public.is_staff());
create policy "Anyone can read categories"
  on public.categories for select
  using (true);

-- Skills
alter table public.skills enable row level security;
create policy "Staff can read skills"
  on public.skills for select
  using (public.is_staff());
create policy "Staff can manage skills"
  on public.skills for all
  using (public.is_staff());

-- Entity Skills
alter table public.entity_skills enable row level security;
create policy "Staff can read entity_skills"
  on public.entity_skills for select
  using (public.is_staff());
create policy "Staff can manage entity_skills"
  on public.entity_skills for all
  using (public.is_staff());

-- Jobs
alter table public.jobs enable row level security;
create policy "Staff can read all jobs"
  on public.jobs for select
  using (public.is_staff());
create policy "Staff can update jobs"
  on public.jobs for update
  using (public.is_staff());

-- Proposals
alter table public.proposals enable row level security;
create policy "Staff can read all proposals"
  on public.proposals for select
  using (public.is_staff());
create policy "Staff can update proposals"
  on public.proposals for update
  using (public.is_staff());

-- Job Matches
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

-- Check Ins
alter table public.check_ins enable row level security;
create policy "Staff can read check ins"
  on public.check_ins for select
  using (public.is_staff());
create policy "Staff can manage check ins"
  on public.check_ins for all
  using (public.is_staff());

-- Job Completion
alter table public.job_completion enable row level security;
create policy "Staff can read job completion"
  on public.job_completion for select
  using (public.is_staff());
create policy "Staff can manage job completion"
  on public.job_completion for all
  using (public.is_staff());

-- Job Payments
alter table public.job_payments enable row level security;
create policy "Staff can read job payments"
  on public.job_payments for select
  using (public.is_staff());
create policy "Staff can manage job payments"
  on public.job_payments for all
  using (public.is_staff());

-- Listings
alter table public.listings enable row level security;
create policy "Staff can read all listings"
  on public.listings for select
  using (public.is_staff());
create policy "Staff can update listings"
  on public.listings for update
  using (public.is_staff());

-- Rental Requests
alter table public.rental_requests enable row level security;
create policy "Staff can read rental requests"
  on public.rental_requests for select
  using (public.is_staff());
create policy "Staff can manage rental requests"
  on public.rental_requests for all
  using (public.is_staff());

-- Rentals
alter table public.rentals enable row level security;
create policy "Staff can read all rentals"
  on public.rentals for select
  using (public.is_staff());
create policy "Staff can update rentals"
  on public.rentals for update
  using (public.is_staff());

-- Return Records
alter table public.return_records enable row level security;
create policy "Staff can read return records"
  on public.return_records for select
  using (public.is_staff());
create policy "Staff can manage return records"
  on public.return_records for all
  using (public.is_staff());

-- Rental Payments
alter table public.rental_payments enable row level security;
create policy "Staff can read rental payments"
  on public.rental_payments for select
  using (public.is_staff());
create policy "Staff can manage rental payments"
  on public.rental_payments for all
  using (public.is_staff());

-- Security Deposits
alter table public.security_deposits enable row level security;
create policy "Staff can read security deposits"
  on public.security_deposits for select
  using (public.is_staff());
create policy "Staff can manage security deposits"
  on public.security_deposits for all
  using (public.is_staff());

-- Transactions
alter table public.transactions enable row level security;
create policy "Staff can read all transactions"
  on public.transactions for select
  using (public.is_staff());
create policy "Staff can insert transactions"
  on public.transactions for insert
  with check (public.is_staff());

-- Trust Ledger
alter table public.trust_ledger enable row level security;
create policy "Staff can read trust ledger"
  on public.trust_ledger for select
  using (public.is_staff());
create policy "Staff can insert trust ledger"
  on public.trust_ledger for insert
  with check (public.is_staff());
create policy "Staff can update trust ledger"
  on public.trust_ledger for update
  using (public.is_staff());

-- Fee Configs
alter table public.fee_configs enable row level security;
create policy "Staff can manage fee configs"
  on public.fee_configs for all
  using (public.is_staff());
create policy "Anyone can read active fee config"
  on public.fee_configs for select
  using (true);

-- App Settings
alter table public.app_settings enable row level security;
create policy "Staff can manage app settings"
  on public.app_settings for all
  using (public.is_staff());
create policy "Anyone can read app settings"
  on public.app_settings for select
  using (true);

-- Wallets
alter table public.wallets enable row level security;
create policy "Staff can read wallets"
  on public.wallets for select
  using (public.is_staff());
create policy "Staff can manage wallets"
  on public.wallets for all
  using (public.is_staff());

-- Galaw Points Packs
alter table public.galaw_points_packs enable row level security;
create policy "Staff can manage packs"
  on public.galaw_points_packs for all
  using (public.is_staff());
create policy "Anyone can read active packs"
  on public.galaw_points_packs for select
  using (true);

-- Galaw Points Transactions
alter table public.galaw_points_transactions enable row level security;
create policy "Staff can read galaw txns"
  on public.galaw_points_transactions for select
  using (public.is_staff());
create policy "Staff can insert galaw txns"
  on public.galaw_points_transactions for insert
  with check (public.is_staff());

-- Verifications
alter table public.verifications enable row level security;
create policy "Staff can read verifications"
  on public.verifications for select
  using (public.is_staff());
create policy "Staff can update verifications"
  on public.verifications for update
  using (public.is_staff());

-- Disputes
alter table public.disputes enable row level security;
create policy "Staff can read disputes"
  on public.disputes for select
  using (public.is_staff());
create policy "Staff can update disputes"
  on public.disputes for update
  using (public.is_staff());

-- Reports
alter table public.reports enable row level security;
create policy "Staff can read reports"
  on public.reports for select
  using (public.is_staff());
create policy "Staff can update reports"
  on public.reports for update
  using (public.is_staff());

-- Appeals
alter table public.appeals enable row level security;
create policy "Staff can read appeals"
  on public.appeals for select
  using (public.is_staff());
create policy "Staff can update appeals"
  on public.appeals for update
  using (public.is_staff());

-- Reviews
alter table public.reviews enable row level security;
create policy "Staff can read reviews"
  on public.reviews for select
  using (public.is_staff());
create policy "Staff can update reviews"
  on public.reviews for update
  using (public.is_staff());

-- Conversations / Messages
alter table public.conversations enable row level security;
create policy "Staff can read conversations"
  on public.conversations for select
  using (public.is_staff());
create policy "Staff can insert conversations"
  on public.conversations for insert
  with check (public.is_staff());
create policy "Staff can update conversations"
  on public.conversations for update
  using (public.is_staff());

alter table public.conversation_participants enable row level security;
create policy "Staff can read participants"
  on public.conversation_participants for select
  using (public.is_staff());
create policy "Staff can insert participants"
  on public.conversation_participants for insert
  with check (public.is_staff());

alter table public.messages enable row level security;
create policy "Staff can read messages"
  on public.messages for select
  using (public.is_staff());
create policy "Staff can insert messages"
  on public.messages for insert
  with check (public.is_staff());

-- Questions / Assessments
alter table public.questions enable row level security;
create policy "Staff can manage questions"
  on public.questions for all
  using (public.is_staff());
create policy "Anyone can read active questions"
  on public.questions for select
  using (true);

alter table public.assessments enable row level security;
create policy "Staff can read assessments"
  on public.assessments for select
  using (public.is_staff());
create policy "Staff can update assessments"
  on public.assessments for update
  using (public.is_staff());

alter table public.assessment_responses enable row level security;
create policy "Staff can read responses"
  on public.assessment_responses for select
  using (public.is_staff());

alter table public.assessment_attempts enable row level security;
create policy "Staff can read assessment attempts"
  on public.assessment_attempts for select
  using (public.is_staff());
create policy "Staff can insert assessment attempts"
  on public.assessment_attempts for insert
  with check (public.is_staff());

alter table public.assessment_retake_overrides enable row level security;
create policy "Staff can read retake overrides"
  on public.assessment_retake_overrides for select
  using (public.is_staff());
create policy "Staff can insert retake overrides"
  on public.assessment_retake_overrides for insert
  with check (public.is_staff());

-- Assessments Tests
alter table public.assessments_tests enable row level security;
create policy "Staff can read assessments tests"
  on public.assessments_tests for select
  using (public.is_staff());
create policy "Staff can manage assessments tests"
  on public.assessments_tests for all
  using (public.is_staff());

-- Incident Logs
alter table public.incident_logs enable row level security;
create policy "Staff can read incident logs"
  on public.incident_logs for select
  using (public.is_staff());
create policy "Staff can insert incident logs"
  on public.incident_logs for insert
  with check (public.is_staff());

-- Notifications
alter table public.notifications enable row level security;
create policy "Staff can read notifications"
  on public.notifications for select
  using (public.is_staff());
create policy "Staff can insert notifications"
  on public.notifications for insert
  with check (public.is_staff());
create policy "Staff can update notifications"
  on public.notifications for update
  using (public.is_staff());

-- Job Tasks
alter table public.job_tasks enable row level security;
create policy "Staff can read job tasks"
  on public.job_tasks for select
  using (public.is_staff());
create policy "Staff can manage job tasks"
  on public.job_tasks for all
  using (public.is_staff());

-- Milestones
alter table public.milestones enable row level security;
create policy "Staff can read milestones"
  on public.milestones for select
  using (public.is_staff());
create policy "Staff can manage milestones"
  on public.milestones for all
  using (public.is_staff());
