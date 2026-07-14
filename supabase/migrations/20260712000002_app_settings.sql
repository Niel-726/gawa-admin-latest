-- ============================================================================
-- Migration 002: App Settings Table
-- Creates a key-value settings table for admin-configurable platform settings.
-- Extensible for future settings beyond service_area.
-- ============================================================================
-- Usage: Execute in Supabase SQL Editor (Dashboard > SQL Editor)
-- ============================================================================

create table if not exists public.app_settings (
  key         text primary key,
  value       text not null,
  updated_by  uuid references public.profiles(id),
  updated_at  timestamptz not null default now()
);

-- RLS: Staff can read/manage, enforced at the backend level too
alter table public.app_settings enable row level security;
create policy "Staff can read app settings"
  on public.app_settings for select
  using (public.is_staff());
create policy "Staff can manage app settings"
  on public.app_settings for all
  using (public.is_staff());

-- Pre-populate default service area setting
insert into public.app_settings (key, value) values
  ('service_area', 'Bulacan, Metro Manila, Pampanga, Nueva Ecija, Rizal, Laguna, Cavite')
 on conflict (key) do nothing;
