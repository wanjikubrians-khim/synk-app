-- Optional user preference for which space opens by default on app launch.
-- Accepts a space UUID or 'all'. Null falls back to the user's personal space ("My Space").
-- Strictly additive and safe for existing onboarded users.

alter table public.profiles
  add column if not exists default_space_id text;
