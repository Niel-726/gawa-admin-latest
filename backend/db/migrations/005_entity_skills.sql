-- ============================================================================
-- Migration 005: Consolidate Skills — Single entity_skills Junction Table
-- Replaces user_skills, job_skills, listing_skills with a single polymorphic
-- entity_skills table. Drops denormalized text[] columns and sync triggers.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Create entity_skills table
-- ---------------------------------------------------------------------------
create table if not exists public.entity_skills (
  entity_skill_id uuid primary key default gen_random_uuid(),
  entity_id       uuid not null,
  entity_type     text not null check (entity_type in ('profile', 'job', 'listing')),
  skill_id        uuid not null references public.skills(skill_id),
  created_at      timestamptz not null default now(),
  unique (entity_id, entity_type, skill_id)
);

create index if not exists idx_entity_skills_entity on public.entity_skills(entity_id, entity_type);
create index if not exists idx_entity_skills_skill  on public.entity_skills(skill_id);

alter table public.entity_skills enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where policyname = 'Staff can read entity_skills' and tablename = 'entity_skills') then
    create policy "Staff can read entity_skills"
      on public.entity_skills for select
      using (public.is_staff());
  end if;
  if not exists (select 1 from pg_policies where policyname = 'Staff can manage entity_skills' and tablename = 'entity_skills') then
    create policy "Staff can manage entity_skills"
      on public.entity_skills for all
      using (public.is_staff());
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Migrate data from old junction tables
-- ---------------------------------------------------------------------------
insert into public.entity_skills (entity_id, entity_type, skill_id)
select user_id, 'profile', skill_id from public.user_skills
on conflict (entity_id, entity_type, skill_id) do nothing;

insert into public.entity_skills (entity_id, entity_type, skill_id)
select job_id, 'job', skill_id from public.job_skills
on conflict (entity_id, entity_type, skill_id) do nothing;

insert into public.entity_skills (entity_id, entity_type, skill_id)
select listing_id, 'listing', skill_id from public.listing_skills
on conflict (entity_id, entity_type, skill_id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. Drop old junction tables
-- ---------------------------------------------------------------------------
drop table if exists public.user_skills cascade;
drop table if exists public.job_skills cascade;
drop table if exists public.listing_skills cascade;

-- ---------------------------------------------------------------------------
-- 4. Drop old sync triggers and functions (with table existence checks)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_tables where tablename = 'user_skills' and schemaname = 'public') then
    drop trigger if exists trg_sync_user_skills_to_profiles on public.user_skills;
  end if;
  if exists (select 1 from pg_tables where tablename = 'job_skills' and schemaname = 'public') then
    drop trigger if exists trg_sync_job_skills_to_jobs on public.job_skills;
  end if;
end $$;
drop function if exists public.sync_user_skills_to_profiles();
drop function if exists public.sync_job_skills_to_jobs();

-- ---------------------------------------------------------------------------
-- 5. Drop old denormalized text[] columns
-- ---------------------------------------------------------------------------
alter table public.profiles drop column if exists skills;
alter table public.jobs drop column if exists skills;
