-- ============================================================================
-- GAWA Admin — Schema Migration
-- Run this in your Supabase SQL Editor (Dashboard > SQL Editor)
-- Adds missing columns and tables required by the seed script
-- ============================================================================

-- ---------------------------------------------------------------------------
-- PROFILES: Add missing columns used by talent profiles & display IDs
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists display_id text;
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists hourly_rate numeric(10,2);
alter table public.profiles add column if not exists availability text default 'available';
alter table public.profiles add column if not exists portfolio_items jsonb default '[]'::jsonb;

-- Extend profiles.status check to include 'active'
alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check
  check (status in ('verified','unverified','flagged','suspended','archived','active'));

-- ---------------------------------------------------------------------------
-- JOBS: Add display_id and extend status check for 'escalated'
-- ---------------------------------------------------------------------------
alter table public.jobs add column if not exists display_id text;

alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('active','finished','flagged','cancelled','escalated'));

-- ---------------------------------------------------------------------------
-- PROPOSALS: Add description column
-- ---------------------------------------------------------------------------
alter table public.proposals add column if not exists description text;

-- ---------------------------------------------------------------------------
-- LISTINGS: Add display_id
-- ---------------------------------------------------------------------------
alter table public.listings add column if not exists display_id text;

-- ---------------------------------------------------------------------------
-- RENTALS: Add display_id
-- ---------------------------------------------------------------------------
alter table public.rentals add column if not exists display_id text;

-- ---------------------------------------------------------------------------
-- REVIEWS: Extend target_type check to allow 'client' reviews
-- ---------------------------------------------------------------------------
alter table public.reviews drop constraint if exists reviews_target_type_check;
alter table public.reviews add constraint reviews_target_type_check
  check (target_type in ('talent','equipment_owner','contractor','client'));

-- ---------------------------------------------------------------------------
-- TRUST LEDGER: Add job_id and description columns
-- ---------------------------------------------------------------------------
alter table public.trust_ledger add column if not exists job_id uuid references public.jobs(id);
alter table public.trust_ledger add column if not exists description text;

-- ---------------------------------------------------------------------------
-- JOB TASKS (milestones for job completion tracking)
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
  created_at  timestamptz not null default now()
);

create index if not exists idx_job_tasks_job  on public.job_tasks(job_id);
create index if not exists idx_job_tasks_status on public.job_tasks(status);

alter table public.job_tasks enable row level security;
create policy "Staff can read job tasks"
  on public.job_tasks for select
  using (public.is_staff());
create policy "Staff can manage job tasks"
  on public.job_tasks for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- NOTIFICATIONS (admin-facing alerts)
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id          uuid primary key default uuid_generate_v4(),
  type        text not null,
  title       text not null,
  description text,
  link        text,
  read        boolean not null default false,
  actor_name  text not null default 'System',
  created_at  timestamptz not null default now()
);

create index if not exists idx_notifications_read   on public.notifications(read);
create index if not exists idx_notifications_created on public.notifications(created_at desc);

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

-- ---------------------------------------------------------------------------
-- ASSESSMENT ATTEMPTS (retake enforcement & history)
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
  created_at      timestamptz not null default now()
);

create index if not exists idx_assessment_attempts_user on public.assessment_attempts(user_id);
create index if not exists idx_assessment_attempts_assessment on public.assessment_attempts(assessment_id);
create index if not exists idx_assessment_attempts_attempted on public.assessment_attempts(attempted_at);

alter table public.assessment_attempts enable row level security;
create policy "Staff can read assessment attempts"
  on public.assessment_attempts for select
  using (public.is_staff());
create policy "Staff can insert assessment attempts"
  on public.assessment_attempts for insert
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- ASSESSMENT RETAKE OVERRIDES (admin-granted retake exceptions)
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

create index if not exists idx_retake_overrides_user on public.assessment_retake_overrides(user_id);
create index if not exists idx_retake_overrides_expiry on public.assessment_retake_overrides(expires_at);

alter table public.assessment_retake_overrides enable row level security;
create policy "Staff can read retake overrides"
  on public.assessment_retake_overrides for select
  using (public.is_staff());
create policy "Staff can insert retake overrides"
  on public.assessment_retake_overrides for insert
  with check (public.is_staff());

-- ---------------------------------------------------------------------------
-- ENTITY NOTES (polymorphic admin notes on any entity)
-- ---------------------------------------------------------------------------
create table if not exists public.entity_notes (
  id           uuid primary key default uuid_generate_v4(),
  entity_type  text not null,
  entity_id    text not null,
  content      text not null,
  author_id    uuid references public.profiles(id),
  author_name  text not null default 'Admin',
  created_at   timestamptz not null default now()
);

create index if not exists idx_entity_notes_entity on public.entity_notes(entity_type, entity_id);

alter table public.entity_notes enable row level security;
create policy "Staff can manage entity notes"
  on public.entity_notes for all
  using (public.is_staff());

-- ---------------------------------------------------------------------------
-- VERIFICATION (add reviewed_at if missing)
-- ---------------------------------------------------------------------------
alter table public.verifications add column if not exists reviewed_at timestamptz;
alter table public.verifications add column if not exists remarks text;

-- ---------------------------------------------------------------------------
-- GALAW POINTS PACKS: Add updated_at if missing
-- ---------------------------------------------------------------------------
alter table public.galaw_points_packs add column if not exists updated_at timestamptz not null default now();

-- ---------------------------------------------------------------------------
-- JOB COMPLETION FLOW: Add review window columns to proposals
-- ---------------------------------------------------------------------------
alter table public.proposals add column if not exists completed_at timestamptz;
alter table public.proposals add column if not exists review_deadline timestamptz;
alter table public.proposals add column if not exists client_responded_at timestamptz;
alter table public.proposals add column if not exists client_response text check (client_response in ('confirmed','disputed'));

alter table public.proposals drop constraint if exists proposals_completion_status_check;
alter table public.proposals add constraint proposals_completion_status_check
  check (completion_status in ('in_progress','completed','verified','disputed'));

-- Add 'disputed' to jobs.status
alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('active','finished','flagged','cancelled','escalated','disputed'));

create index if not exists idx_proposals_completion_review on public.proposals(completion_status, review_deadline);

-- ---------------------------------------------------------------------------
-- PROFILES: Add missing columns
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists suspended_until timestamptz;
alter table public.profiles add column if not exists suspension_reason text;
