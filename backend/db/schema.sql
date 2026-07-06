-- ============================================================================
-- GAWA Admin — Supabase Database Schema
-- Execute this in the Supabase SQL Editor (Dashboard > SQL Editor)
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Profiles (linked to auth.users via trigger)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  display_id        text,
  name              text not null,
  email             text not null unique,
  phone             text,
  role              text not null check (role in ('admin','customer_support','client','talent','contractor','equipment_owner')),
  status            text not null default 'verified' check (status in ('verified','unverified','flagged','suspended','archived')),
  verified          boolean not null default false,
  location          text,
  skills            text[] default '{}',
  rating            numeric(3,2) default 0 check (rating >= 0 and rating <= 5),
  total_jobs        integer default 0,
  galaw_points      integer default 0,
  flags             integer default 0,
  suspended_until      timestamptz,
  suspension_reason    text,
  escalated_to_deletion boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Add display_id to profiles (already added via ALTER TABLE)

-- ---------------------------------------------------------------------------
-- 1b. Entity Notes (polymorphic admin notes on any entity — jobs, disputes, appeals, etc.)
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

-- Add talent-specific profile fields
-- (columns added separately so CREATE TABLE IF NOT EXISTS is not modified)
alter table public.profiles add column if not exists bio text;
alter table public.profiles add column if not exists hourly_rate numeric(10,2);
alter table public.profiles add column if not exists availability text check (availability in ('available','busy')) default 'available';
alter table public.profiles add column if not exists portfolio_items jsonb default '[]'::jsonb;

-- ---------------------------------------------------------------------------
-- 2. User Notes (admin notes on users)
-- ---------------------------------------------------------------------------
create table if not exists public.user_notes (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  content    text not null,
  author_id  uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 3. Categories (skill/service categories)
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
-- 4. Jobs
-- ---------------------------------------------------------------------------
create table if not exists public.jobs (
  id              uuid primary key default uuid_generate_v4(),
  title           text not null,
  type            text not null check (type in ('task-based','contractor-based')),
  description     text,
  status          text not null default 'active' check (status in ('active','finished','flagged','cancelled','escalated')),
  client_id       uuid not null references public.profiles(id),
  budget          numeric(10,2),
  location        text,
  category_id     uuid references public.categories(id),
  skills          text[] default '{}',
  deadline        timestamptz,
  proposal_count  integer default 0,
  flags           integer default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Add display_id to jobs
alter table public.jobs add column if not exists display_id text;

-- ---------------------------------------------------------------------------
-- 5. Proposals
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
  submitted_at        timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 6. Listings (equipment rentals)
-- ---------------------------------------------------------------------------
create table if not exists public.listings (
  id            uuid primary key default uuid_generate_v4(),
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

-- Add display_id to listings
alter table public.listings add column if not exists display_id text;

-- ---------------------------------------------------------------------------
-- 7. Rentals
-- ---------------------------------------------------------------------------
create table if not exists public.rentals (
  id              uuid primary key default uuid_generate_v4(),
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

-- Add display_id to rentals
alter table public.rentals add column if not exists display_id text;

-- ---------------------------------------------------------------------------
-- 8. Transactions
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id             uuid primary key default uuid_generate_v4(),
  type           text not null check (type in ('job_payment','rental_payment','deposit','refund','payout','galaw_purchase','fee')),
  amount         numeric(10,2) not null,
  status         text not null check (status in ('pending','completed','failed','escrow','held','cancelled')),
  payment_method text check (payment_method in ('gcash','bank_transfer','card','wallet')),
  reference      text,
  user_id        uuid not null references public.profiles(id),
  related_id     text,
  related_type   text,
  description    text,
  fee            numeric(10,2) default 0,
  net_amount     numeric(10,2),
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 9. Fee Configurations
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
-- 10. Galaw Points Packs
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
-- 11. Galaw Points Transactions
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
-- 12. Verifications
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
-- 13. Disputes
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
  related_id      text,
  related_type    text,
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
-- 14. Reports
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id              uuid primary key default uuid_generate_v4(),
  type            text not null check (type in ('content_report','user_report')),
  reporter_id     uuid not null references public.profiles(id),
  target_type     text not null,
  target_id       text not null,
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
-- 15. Appeals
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
-- 16. Reviews
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id          uuid primary key default uuid_generate_v4(),
  reviewer_id uuid not null references public.profiles(id),
  target_id   text not null,
  target_type text not null check (target_type in ('talent','equipment_owner','contractor')),
  rating      integer not null check (rating >= 1 and rating <= 5),
  text        text,
  status      text not null default 'published' check (status in ('published','flagged','hidden')),
  flags       integer default 0,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 17. Conversations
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
-- 18. Assessment Questions
-- ---------------------------------------------------------------------------
create table if not exists public.questions (
  id             uuid primary key default uuid_generate_v4(),
  category_id    uuid not null references public.categories(id),
  text           text not null,
  type           text not null default 'multiple_choice' check (type in ('multiple_choice','true_false','essay')),
  options        text[] default '{}',
  correct_answer text,
  points         integer not null default 5,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 19. Assessments
-- ---------------------------------------------------------------------------
create table if not exists public.assessments (
  id            uuid primary key default uuid_generate_v4(),
  user_id       uuid not null references public.profiles(id),
  category_id   uuid not null references public.categories(id),
  status        text not null default 'in_progress' check (status in ('in_progress','completed','graded')),
  score         integer default 0,
  total_points  integer not null default 0,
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
  score         integer default 0
);

-- ---------------------------------------------------------------------------
-- 20. Incident Logs (admin audit trail)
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
-- 21. User Incidents
-- ---------------------------------------------------------------------------
create table if not exists public.user_incidents (
  id              uuid primary key default uuid_generate_v4(),
  type            text not null check (type in ('violation','fraud','damage','abuse','other')),
  severity        text not null check (severity in ('low','medium','high','critical')),
  status          text not null default 'open' check (status in ('open','investigating','resolved','dismissed')),
  module          text not null,
  title           text not null,
  description     text,
  reporter        text,
  respondent_name text,
  assigned_to     uuid references public.profiles(id),
  resolution      text,
  resolved_at     timestamptz,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 22. Trust Ledger (escrows & holds)
-- ---------------------------------------------------------------------------
create table if not exists public.trust_ledger (
  id                uuid primary key default uuid_generate_v4(),
  transaction_id    uuid references public.transactions(id),
  user_id           uuid not null references public.profiles(id),
  type              text not null,
  amount            numeric(10,2) not null,
  balance           numeric(10,2) not null,
  status            text default 'pending',
  release_date      timestamptz,
  release_condition text,
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);


-- ---------------------------------------------------------------------------
-- 23. Job Tasks (milestones for job completion tracking)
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
-- 24. Assessment Attempts (retake enforcement & history)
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
-- 25. Assessment Retake Overrides (admin-granted retake exceptions)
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
-- 26. Notifications (admin-facing alerts)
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


-- ============================================================================
-- TRUST LEDGER AUTO-SYNC TRIGGER
-- Automatically creates/updates trust_ledger entries when transactions change.
-- Handles INSERT and UPDATE events on the transactions table.
-- ============================================================================

create or replace function public.sync_trust_ledger()
returns trigger as $$
declare
  trust_type text;
  trust_amount numeric;
  last_balance numeric;
  new_balance numeric;
begin
  -- Map transaction types to trust ledger entry types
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

  -- If transaction is cancelled/failed and entry exists, sync status and stop
  if new.status in ('cancelled', 'failed') then
    if exists (select 1 from public.trust_ledger where transaction_id = new.id) then
      update public.trust_ledger
      set status = new.status, updated_at = now()
      where transaction_id = new.id;
    end if;
    return new;
  end if;

  -- If entry already exists, update its status (e.g. escrow -> completed)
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

  -- Create new entry only for meaningful statuses
  if new.status in ('pending', 'completed', 'escrow', 'held') then
    -- Calculate running balance from cumulative sum (more robust under concurrent inserts)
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

-- Apply trigger to transactions table
drop trigger if exists trg_sync_trust_ledger on public.transactions;
create trigger trg_sync_trust_ledger
  after insert or update on public.transactions
  for each row execute function public.sync_trust_ledger();


-- ============================================================================
-- INDEXES
-- ============================================================================

-- Profiles
create index if not exists idx_profiles_email    on public.profiles(email);
create index if not exists idx_profiles_role     on public.profiles(role);
create index if not exists idx_profiles_status   on public.profiles(status);

-- User Notes
create index if not exists idx_user_notes_user   on public.user_notes(user_id);

-- Jobs
create index if not exists idx_jobs_status       on public.jobs(status);
create index if not exists idx_jobs_client       on public.jobs(client_id);
create index if not exists idx_jobs_category     on public.jobs(category_id);

-- Proposals
create index if not exists idx_proposals_job     on public.proposals(job_id);
create index if not exists idx_proposals_talent  on public.proposals(talent_id);
create index if not exists idx_proposals_status  on public.proposals(status);

-- Listings
create index if not exists idx_listings_owner    on public.listings(owner_id);
create index if not exists idx_listings_status   on public.listings(status);

-- Rentals
create index if not exists idx_rentals_listing   on public.rentals(listing_id);
create index if not exists idx_rentals_renter    on public.rentals(renter_id);
create index if not exists idx_rentals_status    on public.rentals(status);

-- Transactions
create index if not exists idx_transactions_user    on public.transactions(user_id);
create index if not exists idx_transactions_type    on public.transactions(type);
create index if not exists idx_transactions_status  on public.transactions(status);
create index if not exists idx_transactions_related on public.transactions(related_id, related_type);

-- Verifications
create index if not exists idx_verifications_user   on public.verifications(user_id);
create index if not exists idx_verifications_status on public.verifications(status);

-- Disputes
create index if not exists idx_disputes_status   on public.disputes(status);
create index if not exists idx_disputes_assigned on public.disputes(assigned_to);

-- Reports
create index if not exists idx_reports_status    on public.reports(status);

-- Appeals
create index if not exists idx_appeals_status    on public.appeals(status);

-- Reviews
create index if not exists idx_reviews_target    on public.reviews(target_id, target_type);
create index if not exists idx_reviews_status    on public.reviews(status);

-- Messages
create index if not exists idx_messages_conversation on public.messages(conversation_id);
create index if not exists idx_conv_participants_user on public.conversation_participants(user_id);
create index if not exists idx_conv_participants_conv on public.conversation_participants(conversation_id);

-- Assessments
create index if not exists idx_assessments_user     on public.assessments(user_id);
create index if not exists idx_assessments_category on public.assessments(category_id);
create index if not exists idx_assessments_status   on public.assessments(status);
create index if not exists idx_questions_category   on public.questions(category_id);

-- Galaw Points
create index if not exists idx_galaw_txns_user  on public.galaw_points_transactions(user_id);
create index if not exists idx_galaw_txns_type  on public.galaw_points_transactions(type);

-- Incident Logs
create index if not exists idx_incident_logs_agent  on public.incident_logs(agent_id);
create index if not exists idx_incident_logs_module  on public.incident_logs(module);
create index if not exists idx_incident_logs_action  on public.incident_logs(action);

-- User Incidents
create index if not exists idx_user_incidents_status on public.user_incidents(status);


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

-- Helper: check if the requesting user is an admin or support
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

-- User Notes
alter table public.user_notes enable row level security;
create policy "Staff can manage notes"
  on public.user_notes for all
  using (public.is_staff());

-- Categories
alter table public.categories enable row level security;
create policy "Staff can manage categories"
  on public.categories for all
  using (public.is_staff());
create policy "Anyone can read categories"
  on public.categories for select
  using (true);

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

-- Listings
alter table public.listings enable row level security;
create policy "Staff can read all listings"
  on public.listings for select
  using (public.is_staff());
create policy "Staff can update listings"
  on public.listings for update
  using (public.is_staff());

-- Rentals
alter table public.rentals enable row level security;
create policy "Staff can read all rentals"
  on public.rentals for select
  using (public.is_staff());
create policy "Staff can update rentals"
  on public.rentals for update
  using (public.is_staff());

-- Transactions
alter table public.transactions enable row level security;
create policy "Staff can read all transactions"
  on public.transactions for select
  using (public.is_staff());
create policy "Staff can insert transactions"
  on public.transactions for insert
  with check (public.is_staff());

-- Fee Configs
alter table public.fee_configs enable row level security;
create policy "Staff can manage fee configs"
  on public.fee_configs for all
  using (public.is_staff());
create policy "Anyone can read active fee config"
  on public.fee_configs for select
  using (true);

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

-- Incident Logs
alter table public.incident_logs enable row level security;
create policy "Staff can read incident logs"
  on public.incident_logs for select
  using (public.is_staff());
create policy "Staff can insert incident logs"
  on public.incident_logs for insert
  with check (public.is_staff());

-- User Incidents
alter table public.user_incidents enable row level security;
create policy "Staff can read user incidents"
  on public.user_incidents for select
  using (public.is_staff());
create policy "Staff can update user incidents"
  on public.user_incidents for update
  using (public.is_staff());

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
