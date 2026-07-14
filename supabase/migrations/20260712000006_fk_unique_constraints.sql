-- ============================================================================
-- Migration 006: FK & Unique Constraints — Schema Integrity Improvement
-- Adds missing foreign keys, unique constraints, type fixes (text→uuid),
-- CHECK constraints on polymorphic discriminators, and sync triggers for
-- redundant denormalized columns.
-- ============================================================================
-- Usage: Execute in Supabase SQL Editor
-- ============================================================================

-- ========================================================================
-- PHASE 1: CRITICAL BUG FIXES
-- ========================================================================

-- ---------------------------------------------------------------------------
-- 1a. Fix user_roles: Add missing unique(user_id, role_id)
--      Migration 004's ON CONFLICT(user_id,role_id) DO NOTHING trigger
--      crashes at runtime without this unique constraint.
-- ---------------------------------------------------------------------------
do $$
begin
  -- Deduplicate first: keep the earliest row per (user_id, role_id)
  delete from public.user_roles ur1
  using public.user_roles ur2
  where ur1.user_role_id > ur2.user_role_id
    and ur1.user_id = ur2.user_id
    and ur1.role_id = ur2.role_id;

  if not exists (
    select 1 from pg_constraint
    where conname = 'user_roles_user_id_role_id_key'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.user_roles
    add constraint user_roles_user_id_role_id_key
    unique (user_id, role_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1b. Fix assessment_responses: Add unique(assessment_id, question_id)
--      Prevents multiple answers to the same question per assessment.
-- ---------------------------------------------------------------------------
do $$
begin
  delete from public.assessment_responses ar1
  using public.assessment_responses ar2
  where ar1.id > ar2.id
    and ar1.assessment_id = ar2.assessment_id
    and ar1.question_id = ar2.question_id;

  if not exists (
    select 1 from pg_constraint
    where conname = 'assessment_responses_assessment_id_question_id_key'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.assessment_responses
    add constraint assessment_responses_assessment_id_question_id_key
    unique (assessment_id, question_id);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1c. Fix user_incidents: Add reporter_id and respondent_id FK columns
--      Both were plain text with no link to user profiles.
-- ---------------------------------------------------------------------------
alter table public.user_incidents add column if not exists reporter_id uuid references public.profiles(id);
alter table public.user_incidents add column if not exists respondent_id uuid references public.profiles(id);

-- Backfill reporter_id by matching text names to profile names
update public.user_incidents ui
set reporter_id = p.id
from public.profiles p
where ui.reporter is not null
  and p.name ilike ui.reporter
  and ui.reporter_id is null;

-- Backfill respondent_id by matching text names to profile names
update public.user_incidents ui
set respondent_id = p.id
from public.profiles p
where ui.respondent_name is not null
  and p.name ilike ui.respondent_name
  and ui.respondent_id is null;


-- ========================================================================
-- PHASE 2: TYPE FIXES (text → uuid for polymorphic FK columns)
-- ========================================================================

-- ---------------------------------------------------------------------------
-- 2a. entity_notes.entity_id: text → uuid
--      All referenced entity types (jobs, disputes, appeals, etc.) use UUID PKs.
-- ---------------------------------------------------------------------------
do $$
begin
  -- Validate existing data before casting
  if exists (
    select 1 from public.entity_notes
    where entity_id is not null
      and entity_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise warning 'entity_notes.entity_id contains non-UUID values — skipping type change';
  else
    alter table public.entity_notes alter column entity_id type uuid using entity_id::uuid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2b. reports.target_id: text → uuid
--      All target types ('job', 'user', 'listing') use UUID PKs.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from public.reports
    where target_id is not null
      and target_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise warning 'reports.target_id contains non-UUID values — skipping type change';
  else
    alter table public.reports alter column target_id type uuid using target_id::uuid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2c. reviews.target_id: text → uuid
--      All target types ('talent','equipment_owner','contractor','client')
--      reference profile UUIDs.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from public.reviews
    where target_id is not null
      and target_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise warning 'reviews.target_id contains non-UUID values — skipping type change';
  else
    alter table public.reviews alter column target_id type uuid using target_id::uuid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2d. disputes.related_id: text → uuid
--      Related types ('job', 'rental') use UUID PKs.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from public.disputes
    where related_id is not null
      and related_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise warning 'disputes.related_id contains non-UUID values — skipping type change';
  else
    alter table public.disputes alter column related_id type uuid using related_id::uuid;
  end if;
end $$;


-- ========================================================================
-- PHASE 3: MISSING UNIQUE CONSTRAINTS
-- ========================================================================

-- ---------------------------------------------------------------------------
-- 3a. assessment_attempts: Add unique(user_id, assessment_id, attempted_at)
--      Prevents exact duplicate attempt records.
-- ---------------------------------------------------------------------------
do $$
begin
  delete from public.assessment_attempts aa1
  using public.assessment_attempts aa2
  where aa1.id > aa2.id
    and aa1.user_id = aa2.user_id
    and aa1.assessment_id = aa2.assessment_id
    and aa1.attempted_at = aa2.attempted_at;

  if not exists (
    select 1 from pg_constraint
    where conname = 'assessment_attempts_user_id_assessment_id_attempted_at_key'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.assessment_attempts
    add constraint assessment_attempts_user_id_assessment_id_attempted_at_key
    unique (user_id, assessment_id, attempted_at);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3b. job_matches: Add unique(proposal_id)
--      A proposal should only be matched once. (Table is unused but consistent.)
-- ---------------------------------------------------------------------------
do $$
begin
  delete from public.job_matches jm1
  using public.job_matches jm2
  where jm1.job_match_id > jm2.job_match_id
    and jm1.proposal_id = jm2.proposal_id;

  if not exists (
    select 1 from pg_constraint
    where conname = 'job_matches_proposal_id_key'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.job_matches
    add constraint job_matches_proposal_id_key
    unique (proposal_id);
  end if;
end $$;


-- ========================================================================
-- PHASE 4: CHECK CONSTRAINTS ON POLYMORPHIC DISCRIMINATORS
-- ========================================================================

-- ---------------------------------------------------------------------------
-- 4a. entity_notes.entity_type — restrict to known entity types
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'entity_notes_entity_type_check'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.entity_notes
    add constraint entity_notes_entity_type_check
    check (entity_type in ('job', 'dispute', 'appeal', 'user', 'proposal'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4b. reports.target_type — restrict to known target types
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'reports_target_type_check'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.reports
    add constraint reports_target_type_check
    check (target_type in ('job', 'user', 'listing'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4c. disputes.related_type — restrict to known related types
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'disputes_related_type_check'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.disputes
    add constraint disputes_related_type_check
    check (related_type in ('job', 'rental'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4d. transactions.related_type — restrict to known related types
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'transactions_related_type_check'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.transactions
    add constraint transactions_related_type_check
    check (related_type in ('job', 'rental', 'galaw_pack'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4e. notifications.reference_type — restrict to known reference types
--      (Column added by 003 but never populated — constraint for future use.)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'notifications_reference_type_check'
      and connamespace = (select oid from pg_namespace where nspname = 'public')
  ) then
    alter table public.notifications
    add constraint notifications_reference_type_check
    check (reference_type in ('job', 'dispute', 'appeal', 'proposal'));
  end if;
end $$;


-- ========================================================================
-- PHASE 5: REDUNDANT DENORMALIZED COLUMNS — SYNC TRIGGERS
--   Keep denormalized text columns as display caches but auto-sync them
--   from their corresponding FK columns via triggers.
-- ========================================================================

-- ---------------------------------------------------------------------------
-- 5a. incident_logs: auto-sync agent_name from profiles.name via agent_id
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

-- Backfill existing rows where agent_name may be out of sync
update public.incident_logs il
set agent_name = p.name
from public.profiles p
where il.agent_id = p.id
  and il.agent_name is distinct from p.name;

-- ---------------------------------------------------------------------------
-- 5b. entity_notes: auto-sync author_name from profiles.name via author_id
--      (Table is not currently used by controllers, but trigger ensures
--       correctness when it is adopted.)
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
-- 5c. user_incidents: auto-sync reporter text from profiles.name via reporter_id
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
-- 5d. user_incidents: auto-sync respondent_name text from profiles.name
--     via respondent_id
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

-- Backfill existing user_incidents: sync reporter text where reporter_id was set
update public.user_incidents ui
set reporter = p.name
from public.profiles p
where ui.reporter_id = p.id
  and ui.reporter is distinct from p.name;

-- Backfill existing user_incidents: sync respondent_name where respondent_id was set
update public.user_incidents ui
set respondent_name = p.name
from public.profiles p
where ui.respondent_id = p.id
  and ui.respondent_name is distinct from p.name;
