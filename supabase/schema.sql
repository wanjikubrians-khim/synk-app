-- ==============================================================================
-- SYNK DATABASE SCHEMA
-- Universal Life, Date Commitment & Availability System
-- Run this script in the Supabase SQL Editor: https://supabase.com/dashboard/project/_/sql
-- ==============================================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. PROFILES (Extends Supabase Auth)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null,
  full_name text,
  avatar_url text,
  tagline text default 'Living intentionally',
  created_at timestamptz default timezone('utc'::text, now()) not null
);

-- 2. SPACES (Solo, Couple, Circles)
create table if not exists public.spaces (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  space_type text not null check (space_type in ('personal', 'couple', 'circle')),
  invite_code text unique default upper(substring(md5(random()::text) from 1 for 6)),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default timezone('utc'::text, now()) not null
);

-- 3. SPACE MEMBERS
create table if not exists public.space_members (
  id uuid default gen_random_uuid() primary key,
  space_id uuid references public.spaces(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  role text default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz default timezone('utc'::text, now()) not null,
  unique (space_id, user_id)
);

-- 4. COMMITMENTS & EVENTS (With Anti-Double Booking & Privacy Shield)
create table if not exists public.commitments (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  space_id uuid references public.spaces(id) on delete cascade not null,
  title text not null,
  notes text,
  location text,
  start_time timestamptz not null,
  end_time timestamptz not null,
  status text not null default 'locked' check (status in ('locked', 'soft', 'pending')),
  visibility text not null default 'space' check (visibility in ('private', 'busy_only', 'space', 'public')),
  category text not null default 'date' check (category in ('date', 'solo', 'circle', 'work', 'health', 'chore')),
  streak_count int default 0,
  created_at timestamptz default timezone('utc'::text, now()) not null
);

-- 5. RESTOCK & GROCERY ITEMS
create table if not exists public.restock_items (
  id uuid default gen_random_uuid() primary key,
  space_id uuid references public.spaces(id) on delete cascade not null,
  added_by uuid references public.profiles(id) on delete set null,
  name text not null,
  category text not null default 'pantry' check (category in ('produce', 'fridge', 'pantry', 'household', 'snacks', 'personal')),
  quantity text default '1',
  is_low boolean default false,
  is_completed boolean default false,
  created_at timestamptz default timezone('utc'::text, now()) not null
);

-- 6. MEAL PLANS
create table if not exists public.meal_plans (
  id uuid default gen_random_uuid() primary key,
  space_id uuid references public.spaces(id) on delete cascade not null,
  plan_date date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'prep', 'snack')),
  title text not null,
  notes text,
  created_at timestamptz default timezone('utc'::text, now()) not null
);

-- 7. WISHLIST & SAVINGS BUCKETS
create table if not exists public.wishlist_items (
  id uuid default gen_random_uuid() primary key,
  space_id uuid references public.spaces(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete set null,
  title text not null,
  url text,
  target_amount numeric default 0,
  current_amount numeric default 0,
  cooling_hours int default 48,
  cooling_until timestamptz,
  is_purchased boolean default false,
  created_at timestamptz default timezone('utc'::text, now()) not null
);

-- ==============================================================================
-- REAL-TIME SYNC CONFIGURATION
-- ==============================================================================
alter publication supabase_realtime add table public.commitments;
alter publication supabase_realtime add table public.restock_items;
alter publication supabase_realtime add table public.meal_plans;
alter publication supabase_realtime add table public.wishlist_items;

-- ==============================================================================
-- PUBLIC AVAILABILITY / BUSY SHIELD FUNCTION
-- Anyone with your booking link can see when you are BUSY without seeing private details
-- ==============================================================================
create or replace function public.get_public_busy_slots(
  target_username text,
  range_start timestamptz,
  range_end timestamptz
)
returns table (
  slot_start timestamptz,
  slot_end timestamptz,
  status text
)
language plpgsql
security definer
as $$
begin
  return query
  select 
    c.start_time as slot_start,
    c.end_time as slot_end,
    'BUSY'::text as status
  from public.commitments c
  join public.profiles p on p.id = c.user_id
  where p.username = target_username
    and c.start_time < range_end
    and c.end_time > range_start
    and c.status in ('locked', 'pending');
end;
$$;

-- ==============================================================================
-- AUTOMATIC PROFILE CREATION TRIGGER
-- ==============================================================================
create or replace function public.handle_new_user()
returns trigger as $$
declare
  default_space_id uuid;
  user_name_val text;
begin
  user_name_val := coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1));
  
  -- Insert profile
  insert into public.profiles (id, username, full_name, avatar_url)
  values (
    new.id,
    user_name_val,
    coalesce(new.raw_user_meta_data->>'full_name', user_name_val),
    new.raw_user_meta_data->>'avatar_url'
  );

  -- Create default Personal space
  insert into public.spaces (name, space_type, created_by)
  values ('My Space', 'personal', new.id)
  returning id into default_space_id;

  -- Add user as owner of their personal space
  insert into public.space_members (space_id, user_id, role)
  values (default_space_id, new.id, 'owner');

  return new;
end;
$$ language plpgsql security definer;

-- Trigger on auth.users insert
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ==============================================================================
alter table public.profiles enable row level security;
alter table public.spaces enable row level security;
alter table public.space_members enable row level security;
alter table public.commitments enable row level security;
alter table public.restock_items enable row level security;
alter table public.meal_plans enable row level security;
alter table public.wishlist_items enable row level security;

-- Profiles: Public read, self write
create policy "Public profiles are viewable by everyone" on public.profiles for select using (true);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);

-- Space access: members only
create policy "Members can view their spaces" on public.spaces for select
  using (exists (select 1 from public.space_members where space_id = public.spaces.id and user_id = auth.uid()));

create policy "Users can create spaces" on public.spaces for insert
  with check (auth.uid() = created_by);

-- Space members
create policy "Members can view space memberships" on public.space_members for select
  using (exists (select 1 from public.space_members sm where sm.space_id = public.space_members.space_id and sm.user_id = auth.uid()));

create policy "Users can join spaces" on public.space_members for insert
  with check (auth.uid() = user_id);

-- Commitments: Members of space can view and edit
create policy "Members can view commitments in their spaces" on public.commitments for select
  using (exists (select 1 from public.space_members sm where sm.space_id = public.commitments.space_id and sm.user_id = auth.uid()));

create policy "Members can insert commitments in their spaces" on public.commitments for insert
  with check (exists (select 1 from public.space_members sm where sm.space_id = public.commitments.space_id and sm.user_id = auth.uid()));

create policy "Creators or space members can update commitments" on public.commitments for update
  using (exists (select 1 from public.space_members sm where sm.space_id = public.commitments.space_id and sm.user_id = auth.uid()));

create policy "Creators can delete commitments" on public.commitments for delete
  using (auth.uid() = user_id);

-- Restock items
create policy "Space members can view restock" on public.restock_items for select
  using (exists (select 1 from public.space_members sm where sm.space_id = public.restock_items.space_id and sm.user_id = auth.uid()));

create policy "Space members can insert restock" on public.restock_items for insert
  with check (exists (select 1 from public.space_members sm where sm.space_id = public.restock_items.space_id and sm.user_id = auth.uid()));

create policy "Space members can update restock" on public.restock_items for update
  using (exists (select 1 from public.space_members sm where sm.space_id = public.restock_items.space_id and sm.user_id = auth.uid()));

create policy "Space members can delete restock" on public.restock_items for delete
  using (exists (select 1 from public.space_members sm where sm.space_id = public.restock_items.space_id and sm.user_id = auth.uid()));

-- Meal plans
create policy "Space members can view meals" on public.meal_plans for select
  using (exists (select 1 from public.space_members sm where sm.space_id = public.meal_plans.space_id and sm.user_id = auth.uid()));

create policy "Space members can modify meals" on public.meal_plans for all
  using (exists (select 1 from public.space_members sm where sm.space_id = public.meal_plans.space_id and sm.user_id = auth.uid()));

-- Wishlist
create policy "Space members can view wishlist" on public.wishlist_items for select
  using (exists (select 1 from public.space_members sm where sm.space_id = public.wishlist_items.space_id and sm.user_id = auth.uid()));

create policy "Space members can modify wishlist" on public.wishlist_items for all
  using (exists (select 1 from public.space_members sm where sm.space_id = public.wishlist_items.space_id and sm.user_id = auth.uid()));
