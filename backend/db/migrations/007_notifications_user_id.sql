-- Migration 007: Add user_id to notifications table
-- Previously, notifications had no recipient — markAllRead affected ALL users.
-- Now each notification is scoped to a specific user.

alter table if exists public.notifications
  add column if not exists user_id uuid references public.profiles(id) on delete cascade;

create index if not exists idx_notifications_user_id on public.notifications(user_id);
create index if not exists idx_notifications_user_read on public.notifications(user_id, read);
