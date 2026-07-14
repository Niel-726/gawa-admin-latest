-- ============================================================================
-- GAWA Admin — Add missing profiles columns
-- ============================================================================

alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists suspended_until timestamptz;
alter table public.profiles add column if not exists suspension_reason text;
alter table public.profiles add column if not exists escalated_to_deletion boolean not null default false;
