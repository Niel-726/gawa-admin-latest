-- ============================================================================
-- Migration 004: Schema Cleanup — Remove Duplications, Merge Tables
-- Resolves the 5 phases of schema cleanup recommended by the code review:
--   Phase 1: Roles cleanup (profiles.role → user_roles)
--   Phase 2: Merge 4 profile tables → role_profiles
--   Phase 3: Skills sync triggers from junction tables
--   Phase 4: job_tasks ↔ milestones cleanup
--   Phase 5: job_completion cleanup (proposals deprecation)
-- ============================================================================
-- Usage: Execute in Supabase SQL Editor
-- ============================================================================

-- ========================================================================
-- SECTION A: Phase 1 — Roles Cleanup
--   Make profiles.role nullable (deprecated, kept for display)
--   Sync profiles.role changes to user_roles automatically
--   Backfill user_roles for all existing profiles
-- ========================================================================

-- 1a. Allow profiles.role to be NULL (it's now a derived/display-only field)
alter table public.profiles alter column role drop not null;

-- 1b. Create or replace the sync trigger: profiles.role → user_roles
create or replace function public.sync_profiles_role_to_user_roles()
returns trigger as $$
begin
  if new.role is not null then
    -- Ensure the role exists in the roles table
    insert into public.roles (role_name) values (new.role)
    on conflict (role_name) do nothing;

    -- Sync to user_roles (upsert semantics)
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

-- 1c. Backfill user_roles for all existing profiles that have a role set
--     (idempotent — safe to re-run)
insert into public.roles (role_name)
select distinct p.role from public.profiles p
where p.role is not null
  and not exists (select 1 from public.roles r where r.role_name = p.role);

insert into public.user_roles (user_id, role_id)
select p.id, r.role_id
from public.profiles p
join public.roles r on r.role_name = p.role
where p.role is not null
  and not exists (
    select 1 from public.user_roles ur
    where ur.user_id = p.id and ur.role_id = r.role_id
  );

-- 1d. Update handle_new_user trigger to also set profiles.role
--     (the sync trigger will handle user_roles creation)
--     No change needed — the existing trigger already sets profiles.role,
--     and the new sync trigger above will fire to create user_roles entry.


-- ========================================================================
-- SECTION B: Phase 3 — Skills Sync Triggers
--   Auto-sync profiles.skills (text[]) from user_skills junction table
--   Auto-sync jobs.skills (text[]) from job_skills junction table
--   The array columns act as a denormalized cache for backward compat
-- ========================================================================

-- 2a. Sync user_skills → profiles.skills
create or replace function public.sync_user_skills_to_profiles()
returns trigger as $$
declare
  v_skills text[];
begin
  select array_agg(s.skill_name order by s.skill_name)
  into v_skills
  from public.user_skills us
  join public.skills s on s.skill_id = us.skill_id
  where us.user_id = coalesce(new.user_id, old.user_id);

  update public.profiles
  set skills = coalesce(v_skills, '{}'::text[]),
      updated_at = now()
  where id = coalesce(new.user_id, old.user_id);

  return coalesce(new, old);
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_user_skills_to_profiles on public.user_skills;
create trigger trg_sync_user_skills_to_profiles
  after insert or update or delete on public.user_skills
  for each row execute function public.sync_user_skills_to_profiles();

-- 2b. Sync job_skills → jobs.skills
create or replace function public.sync_job_skills_to_jobs()
returns trigger as $$
declare
  v_skills text[];
begin
  select array_agg(s.skill_name order by s.skill_name)
  into v_skills
  from public.job_skills js
  join public.skills s on s.skill_id = js.skill_id
  where js.job_id = coalesce(new.job_id, old.job_id);

  update public.jobs
  set skills = coalesce(v_skills, '{}'::text[]),
      updated_at = now()
  where id = coalesce(new.job_id, old.job_id);

  return coalesce(new, old);
end;
$$ language plpgsql security definer;

drop trigger if exists trg_sync_job_skills_to_jobs on public.job_skills;
create trigger trg_sync_job_skills_to_jobs
  after insert or update or delete on public.job_skills
  for each row execute function public.sync_job_skills_to_jobs();

-- 2c. Backfill: sync existing junction data into array columns
do $$
begin
  -- User skills
  update public.profiles p
  set skills = coalesce((
    select array_agg(s.skill_name order by s.skill_name)
    from public.user_skills us
    join public.skills s on s.skill_id = us.skill_id
    where us.user_id = p.id
  ), '{}'::text[]),
  updated_at = now();

  -- Job skills
  update public.jobs j
  set skills = coalesce((
    select array_agg(s.skill_name order by s.skill_name)
    from public.job_skills js
    join public.skills s on s.skill_id = js.skill_id
    where js.job_id = j.id
  ), '{}'::text[]),
  updated_at = now();
end $$;


-- ========================================================================
-- SECTION C: Phase 4 — job_tasks ↔ milestones Cleanup
--   Remove duplicate milestone columns from job_tasks
--   Link job_tasks to milestones via FK
-- ========================================================================

-- 3a. Remove milestone columns from job_tasks (added in migration 003)
alter table public.job_tasks drop column if exists milestone_order;
alter table public.job_tasks drop column if exists milestone_status;
alter table public.job_tasks drop column if exists due_date;

-- 3b. Add milestone_id FK to link job_tasks to milestones
alter table public.job_tasks add column if not exists milestone_id uuid references public.milestones(milestone_id);

create index if not exists idx_job_tasks_milestone on public.job_tasks(milestone_id);


-- ========================================================================
-- SECTION D: Phase 2 — Merge 4 Profile Tables into role_profiles
--   Replaces client_profile, talent_profile, contractor_profile,
--   and equipment_owner_profile with a single role_profiles table
-- ========================================================================

-- 4a. Create the unified role_profiles table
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

create index if not exists idx_role_profiles_user     on public.role_profiles(user_id);
create index if not exists idx_role_profiles_role_type on public.role_profiles(role_type);

alter table public.role_profiles enable row level security;
create policy "Staff can read role profiles"
  on public.role_profiles for select
  using (public.is_staff());
create policy "Staff can manage role profiles"
  on public.role_profiles for all
  using (public.is_staff());

-- 4b. Migrate data from old profile tables (each is a separate INSERT for clarity)
insert into public.role_profiles (user_id, role_type, following, followers, completed_jobs, average_rating, meta)
select user_id, 'client', following, followers, 0, 0, '{}'::jsonb
from public.client_profile
where not exists (
  select 1 from public.role_profiles rp
  where rp.user_id = client_profile.user_id and rp.role_type = 'client'
);

insert into public.role_profiles (user_id, role_type, following, followers, completed_jobs, average_rating, meta)
select user_id, 'talent', following, followers, completed_jobs, average_rating, '{}'::jsonb
from public.talent_profile
where not exists (
  select 1 from public.role_profiles rp
  where rp.user_id = talent_profile.user_id and rp.role_type = 'talent'
);

insert into public.role_profiles (user_id, role_type, following, followers, completed_jobs, average_rating, meta)
select user_id, 'contractor', following, followers, completed_jobs, average_rating, '{}'::jsonb
from public.contractor_profile
where not exists (
  select 1 from public.role_profiles rp
  where rp.user_id = contractor_profile.user_id and rp.role_type = 'contractor'
);

insert into public.role_profiles (user_id, role_type, following, followers, completed_jobs, average_rating, meta)
select user_id, 'equipment_owner', following, followers, 0, average_rating, '{}'::jsonb
from public.equipment_owner_profile
where not exists (
  select 1 from public.role_profiles rp
  where rp.user_id = equipment_owner_profile.user_id and rp.role_type = 'equipment_owner'
);

-- 4c. Drop the old 4 profile tables (only after confirming data migration)
drop table if exists public.client_profile cascade;
drop table if exists public.talent_profile cascade;
drop table if exists public.contractor_profile cascade;
drop table if exists public.equipment_owner_profile cascade;


-- ========================================================================
-- SECTION E: Phase 5 — job_completion Cleanup
--   Link proposals to job_completion
--   Add FK and migrate existing proposal completion data
-- ========================================================================

-- 5a. Add job_completion_id FK to proposals
alter table public.proposals add column if not exists job_completion_id uuid references public.job_completion(job_completion_id);

create index if not exists idx_proposals_job_completion on public.proposals(job_completion_id);


-- ========================================================================
-- SECTION F: Auto-create role_profiles from user_roles
--   When a user_role is created, ensure a matching role_profiles row exists
-- ========================================================================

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

-- 5b. Migrate existing completion data from proposals → job_completion
--     Only for proposals that have completion_status = 'completed' or 'verified'
insert into public.job_completion (job_match_id, submitted_by, message, requested_at, confirmed_at)
select
  null,  -- job_match_id not available in proposals; will be linked later
  null,  -- submitted_by not tracked at proposal level
  coalesce(p.proof_of_completion, 'Migrated from proposal completion'),
  p.completed_at,
  p.client_responded_at
from public.proposals p
where p.completion_status in ('completed', 'verified')
  and p.completed_at is not null
  and not exists (
    select 1 from public.job_completion jc
    where jc.job_completion_id = p.job_completion_id
  );

-- 5c. Update proposals to reference the migrated job_completion rows
--     (links them for future workflow)
do $$
declare
  v_rec record;
begin
  for v_rec in
    select p.id as proposal_id, jc.job_completion_id
    from public.proposals p
    join public.job_completion jc on jc.requested_at = p.completed_at
    where p.completion_status in ('completed', 'verified')
      and p.job_completion_id is null
  loop
    update public.proposals
    set job_completion_id = v_rec.job_completion_id
    where id = v_rec.proposal_id;
  end loop;
end $$;
