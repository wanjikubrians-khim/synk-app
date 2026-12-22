-- ==============================================================================
-- Migration: Synk Life Vision Review & Annual Pillar Scorecard
-- Stores personal life-pillar goals (Career, Skills, Identity, Relationships,
-- Health, Life Milestones, Money & Freedom) with strict per-user RLS.
-- ==============================================================================

create table if not exists public.synk_life_goals (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users on delete cascade not null,
  review_year int not null default 2026,
  pillar text not null,
  title text not null,
  goal_type text not null default 'Vision',
  status text not null default 'in_progress' check (status in ('achieved', 'in_progress', 'missed')),
  reflection text,
  sort_order int not null default 0,
  created_at timestamptz default timezone('utc'::text, now()) not null
);

create index if not exists idx_synk_life_goals_user_year
  on public.synk_life_goals (user_id, review_year, sort_order);

alter table public.synk_life_goals enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'synk_life_goals' and policyname = 'synk_life_goals_own'
  ) then
    create policy synk_life_goals_own on public.synk_life_goals
      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
  end if;
end $$;
