-- ==============================================================================
-- SYNK MIGRATION: auth + backend hardening
-- Run AFTER supabase/schema.sql. Safe to re-run (idempotent).
--
-- What this fixes:
--   * Anyone could add themselves to ANY space ("Users can join spaces" policy).
--   * Members could not see co-members (space_members select = own rows only).
--   * Space creators could not read back their own space right after insert.
--   * update/"for all" policies had no WITH CHECK, so rows could be moved into
--     spaces the user is not a member of.
--   * 'private' commitments were visible to every space member.
--   * handle_new_user crashed for phone/WhatsApp signups (email is null ->
--     username null) and on username collisions (unique violation), which
--     blocks signup entirely.
--   * SECURITY DEFINER functions had no fixed search_path.
--   * get_public_busy_slots had no range cap (full calendar dump).
--   * Columns used by the app but missing from the DB: spaces.partner_name,
--     commitments.reminder / partner_approved, wishlist_items.frequency / target_date.
--   * Invites added people to spaces instantly with no consent; now an
--     invitations table + RPCs (invite / accept / decline / leave / join by code).
--   * No indexes on the foreign keys every RLS check filters on.
-- ==============================================================================

begin;

-- ------------------------------------------------------------------------------
-- 1. MISSING COLUMNS
-- ------------------------------------------------------------------------------
alter table public.profiles        add column if not exists updated_at timestamptz not null default now();
alter table public.spaces          add column if not exists partner_name text;
alter table public.commitments     add column if not exists reminder text not null default 'none';
alter table public.commitments     add column if not exists partner_approved boolean not null default false;
alter table public.commitments     add column if not exists source text not null default 'app';
alter table public.commitments     add column if not exists proposer_name text;
alter table public.commitments     add column if not exists updated_at timestamptz not null default now();
alter table public.wishlist_items  add column if not exists frequency text;
alter table public.wishlist_items  add column if not exists target_date date;

-- ------------------------------------------------------------------------------
-- 2. CONSTRAINTS (NOT VALID so existing bad rows do not block the migration;
--    run `alter table ... validate constraint ...` after cleaning data)
-- ------------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commitments_time_order') then
    alter table public.commitments add constraint commitments_time_order
      check (end_time > start_time) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commitments_reminder_check') then
    alter table public.commitments add constraint commitments_reminder_check
      check (reminder in ('none','at_time','15m','30m','1h','2h','1d')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commitments_source_check') then
    alter table public.commitments add constraint commitments_source_check
      check (source in ('app','booking')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'commitments_title_len') then
    alter table public.commitments add constraint commitments_title_len
      check (char_length(title) between 1 and 200) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wishlist_frequency_check') then
    alter table public.wishlist_items add constraint wishlist_frequency_check
      check (frequency is null or frequency in ('weekly','monthly','date','general')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wishlist_amounts_nonneg') then
    alter table public.wishlist_items add constraint wishlist_amounts_nonneg
      check (target_amount >= 0 and current_amount >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_username_format') then
    alter table public.profiles add constraint profiles_username_format
      check (username ~ '^[a-z0-9_-]{3,30}$') not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'spaces_name_len') then
    alter table public.spaces add constraint spaces_name_len
      check (char_length(name) between 1 and 60) not valid;
  end if;
end $$;

-- Case-insensitive username uniqueness ("Brian" and "brian" must not both exist)
create unique index if not exists profiles_username_lower_key on public.profiles (lower(username));

-- ------------------------------------------------------------------------------
-- 3. INDEXES (every RLS check filters on these)
-- ------------------------------------------------------------------------------
create index if not exists space_members_user_idx        on public.space_members (user_id);
create index if not exists commitments_space_start_idx   on public.commitments (space_id, start_time);
create index if not exists commitments_user_start_idx    on public.commitments (user_id, start_time);
create index if not exists restock_items_space_idx       on public.restock_items (space_id);
create index if not exists meal_plans_space_date_idx     on public.meal_plans (space_id, plan_date);
create index if not exists wishlist_items_space_idx      on public.wishlist_items (space_id);

-- ------------------------------------------------------------------------------
-- 4. INVITATIONS
-- ------------------------------------------------------------------------------
create table if not exists public.space_invitations (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  invited_user_id uuid not null references public.profiles(id) on delete cascade,
  invited_by uuid references public.profiles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','revoked')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index if not exists space_invitations_one_pending
  on public.space_invitations (space_id, invited_user_id) where status = 'pending';
create index if not exists space_invitations_invitee_idx
  on public.space_invitations (invited_user_id) where status = 'pending';

alter table public.space_invitations enable row level security;

-- ------------------------------------------------------------------------------
-- 5. RLS HELPERS (SECURITY DEFINER avoids recursive RLS on space_members)
-- ------------------------------------------------------------------------------
create or replace function public.is_space_member(p_space_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.space_members
    where space_id = p_space_id and user_id = (select auth.uid())
  );
$$;

create or replace function public.is_space_owner(p_space_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.space_members
    where space_id = p_space_id and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

create or replace function public.has_pending_invite(p_space_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.space_invitations
    where space_id = p_space_id and invited_user_id = (select auth.uid()) and status = 'pending'
  );
$$;

revoke all on function public.is_space_member(uuid)   from public, anon;
revoke all on function public.is_space_owner(uuid)    from public, anon;
revoke all on function public.has_pending_invite(uuid) from public, anon;
grant execute on function public.is_space_member(uuid)    to authenticated;
grant execute on function public.is_space_owner(uuid)     to authenticated;
grant execute on function public.has_pending_invite(uuid) to authenticated;

-- ------------------------------------------------------------------------------
-- 6. REPLACE ALL POLICIES
-- ------------------------------------------------------------------------------
-- Drop every existing policy on our tables so this file is the single source of truth
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles','spaces','space_members','space_invitations','commitments',
                        'restock_items','meal_plans','wishlist_items')
  loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- PROFILES: signed-in users can read profiles (needed for member lists / search);
-- anonymous visitors use get_public_profile() instead. Users update only themselves.
create policy profiles_select_authenticated on public.profiles
  for select to authenticated using (true);
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- SPACES
create policy spaces_select on public.spaces
  for select to authenticated
  using (
    public.is_space_member(id)
    or created_by = (select auth.uid())
    or public.has_pending_invite(id)
  );
create policy spaces_insert on public.spaces
  for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy spaces_update_owner on public.spaces
  for update to authenticated
  using (public.is_space_owner(id))
  with check (public.is_space_owner(id));
create policy spaces_delete_owner on public.spaces
  for delete to authenticated
  using (public.is_space_owner(id) and space_type <> 'personal');

-- SPACE MEMBERS: see everyone in spaces you belong to. Joining only via RPCs,
-- except the creator adding themselves as owner of a space they just created.
create policy space_members_select on public.space_members
  for select to authenticated
  using (public.is_space_member(space_id));
create policy space_members_insert_creator on public.space_members
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and exists (select 1 from public.spaces s
                where s.id = space_id and s.created_by = (select auth.uid()))
  );
create policy space_members_delete on public.space_members
  for delete to authenticated
  using (
    (user_id = (select auth.uid()) and role <> 'owner')
    or (public.is_space_owner(space_id) and user_id <> (select auth.uid()))
  );

-- INVITATIONS: read-only through RLS; writes go through RPCs
create policy space_invitations_select on public.space_invitations
  for select to authenticated
  using (invited_user_id = (select auth.uid()) or public.is_space_member(space_id));

-- COMMITMENTS
create policy commitments_select on public.commitments
  for select to authenticated
  using (
    public.is_space_member(space_id)
    and (visibility <> 'private' or user_id = (select auth.uid()))
  );
create policy commitments_insert on public.commitments
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_space_member(space_id));
create policy commitments_update on public.commitments
  for update to authenticated
  using (
    user_id = (select auth.uid())
    or (public.is_space_member(space_id) and visibility <> 'private')
  )
  with check (public.is_space_member(space_id));
create policy commitments_delete on public.commitments
  for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_space_owner(space_id));

-- SHARED LISTS (restock, meals, wishlist): space members only, both directions
create policy restock_select on public.restock_items for select to authenticated
  using (public.is_space_member(space_id));
create policy restock_insert on public.restock_items for insert to authenticated
  with check (public.is_space_member(space_id) and (added_by is null or added_by = (select auth.uid())));
create policy restock_update on public.restock_items for update to authenticated
  using (public.is_space_member(space_id)) with check (public.is_space_member(space_id));
create policy restock_delete on public.restock_items for delete to authenticated
  using (public.is_space_member(space_id));

create policy meals_select on public.meal_plans for select to authenticated
  using (public.is_space_member(space_id));
create policy meals_insert on public.meal_plans for insert to authenticated
  with check (public.is_space_member(space_id));
create policy meals_update on public.meal_plans for update to authenticated
  using (public.is_space_member(space_id)) with check (public.is_space_member(space_id));
create policy meals_delete on public.meal_plans for delete to authenticated
  using (public.is_space_member(space_id));

create policy wishlist_select on public.wishlist_items for select to authenticated
  using (public.is_space_member(space_id));
create policy wishlist_insert on public.wishlist_items for insert to authenticated
  with check (public.is_space_member(space_id) and (user_id is null or user_id = (select auth.uid())));
create policy wishlist_update on public.wishlist_items for update to authenticated
  using (public.is_space_member(space_id)) with check (public.is_space_member(space_id));
create policy wishlist_delete on public.wishlist_items for delete to authenticated
  using (public.is_space_member(space_id));

-- ------------------------------------------------------------------------------
-- 7. ROW TRIGGERS
-- ------------------------------------------------------------------------------
-- Ownership of a commitment can never be reassigned by an update; bump updated_at
create or replace function public.commitments_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.user_id := old.user_id;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists commitments_before_update on public.commitments;
create trigger commitments_before_update before update on public.commitments
  for each row execute function public.commitments_before_update();

create or replace function public.profiles_before_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.id := old.id;
  new.created_at := old.created_at;
  new.username := lower(new.username);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists profiles_before_update on public.profiles;
create trigger profiles_before_update before update on public.profiles
  for each row execute function public.profiles_before_update();

-- ------------------------------------------------------------------------------
-- 8. SIGNUP TRIGGER (fixes phone signups + username collisions)
-- ------------------------------------------------------------------------------
create or replace function public.generate_unique_username(p_base text)
returns text language plpgsql set search_path = '' as $$
declare
  base text;
  candidate text;
  n int := 0;
begin
  base := lower(regexp_replace(coalesce(p_base, ''), '[^a-zA-Z0-9_-]', '', 'g'));
  if char_length(base) < 3 then base := 'user' || base; end if;
  base := left(base, 24);
  candidate := base;
  while exists (select 1 from public.profiles where lower(username) = candidate) loop
    n := n + 1;
    candidate := base || floor(random() * 9000 + 1000)::int::text;
    if n > 20 then
      candidate := base || replace(gen_random_uuid()::text, '-', '');
      candidate := left(candidate, 30);
      exit;
    end if;
  end loop;
  return candidate;
end $$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  default_space_id uuid;
  wanted text;
  final_username text;
begin
  wanted := coalesce(
    nullif(new.raw_user_meta_data->>'username', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'user'
  );
  final_username := public.generate_unique_username(wanted);

  insert into public.profiles (id, username, full_name, avatar_url)
  values (
    new.id,
    final_username,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), final_username),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;

  if not exists (
    select 1 from public.spaces where created_by = new.id and space_type = 'personal'
  ) then
    insert into public.spaces (name, space_type, created_by)
    values ('My Space', 'personal', new.id)
    returning id into default_space_id;

    insert into public.space_members (space_id, user_id, role)
    values (default_space_id, new.id, 'owner');
  end if;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 9. RPCs (authenticated)
-- ------------------------------------------------------------------------------

-- Create a shared space and add caller as owner, atomically
create or replace function public.create_space(p_name text, p_space_type text, p_partner_name text default null)
returns public.spaces
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  s public.spaces;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_space_type not in ('couple','circle') then raise exception 'invalid_space_type'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'invalid_space_name'; end if;

  insert into public.spaces (name, space_type, created_by, partner_name)
  values (trim(p_name), p_space_type, uid, nullif(trim(coalesce(p_partner_name, '')), ''))
  returning * into s;

  insert into public.space_members (space_id, user_id, role) values (s.id, uid, 'owner');
  return s;
end $$;

-- Invite by @username or exact email. Returns json { status, invitation_id, user }
create or replace function public.invite_to_space(p_space_id uuid, p_identifier text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  ident text := lower(trim(regexp_replace(coalesce(p_identifier, ''), '^@', '')));
  target public.profiles;
  sp public.spaces;
  occupied int;
  inv_id uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if ident = '' then raise exception 'identifier_required'; end if;

  select * into sp from public.spaces where id = p_space_id;
  if sp.id is null or not public.is_space_member(p_space_id) then
    raise exception 'space_not_found_or_forbidden' using errcode = '42501';
  end if;
  if sp.space_type = 'personal' then raise exception 'cannot_invite_to_personal_space'; end if;

  if position('@' in ident) > 0 then
    select p.* into target
    from public.profiles p join auth.users u on u.id = p.id
    where lower(u.email) = ident;
  else
    select * into target from public.profiles where lower(username) = ident;
  end if;

  if target.id is null then raise exception 'user_not_found' using errcode = 'P0002'; end if;
  if target.id = uid then raise exception 'cannot_invite_self'; end if;

  if exists (select 1 from public.space_members where space_id = p_space_id and user_id = target.id) then
    return jsonb_build_object('status', 'already_member',
      'user', jsonb_build_object('id', target.id, 'username', target.username, 'full_name', target.full_name));
  end if;

  if sp.space_type = 'couple' then
    select (select count(*) from public.space_members where space_id = p_space_id)
         + (select count(*) from public.space_invitations where space_id = p_space_id and status = 'pending')
      into occupied;
    if occupied >= 2 then raise exception 'couple_space_full'; end if;
  end if;

  insert into public.space_invitations (space_id, invited_user_id, invited_by)
  values (p_space_id, target.id, uid)
  on conflict (space_id, invited_user_id) where status = 'pending' do nothing
  returning id into inv_id;

  return jsonb_build_object(
    'status', case when inv_id is null then 'already_invited' else 'invited' end,
    'invitation_id', inv_id,
    'user', jsonb_build_object('id', target.id, 'username', target.username, 'full_name', target.full_name)
  );
end $$;

-- Pending invitations for the caller, with space + inviter details
create or replace function public.list_my_invitations()
returns table (
  invitation_id uuid,
  space_id uuid,
  space_name text,
  space_type text,
  invited_by_username text,
  invited_by_name text,
  created_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select i.id, s.id, s.name, s.space_type, p.username, p.full_name, i.created_at
  from public.space_invitations i
  join public.spaces s on s.id = i.space_id
  left join public.profiles p on p.id = i.invited_by
  where i.invited_user_id = auth.uid() and i.status = 'pending'
  order by i.created_at desc;
$$;

-- Accept or decline. Accepting creates the membership.
create or replace function public.respond_to_invitation(p_invitation_id uuid, p_accept boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  inv public.space_invitations;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;

  select * into inv from public.space_invitations
  where id = p_invitation_id and invited_user_id = uid and status = 'pending'
  for update;
  if inv.id is null then raise exception 'invitation_not_found' using errcode = 'P0002'; end if;

  update public.space_invitations
     set status = case when p_accept then 'accepted' else 'declined' end,
         responded_at = now()
   where id = inv.id;

  if p_accept then
    insert into public.space_members (space_id, user_id, role)
    values (inv.space_id, uid, 'member')
    on conflict (space_id, user_id) do nothing;
  end if;

  return jsonb_build_object('status', case when p_accept then 'accepted' else 'declined' end,
                            'space_id', inv.space_id);
end $$;

-- Join with a pair/invite code
create or replace function public.join_space_by_code(p_code text)
returns public.spaces
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sp public.spaces;
  members int;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into sp from public.spaces where invite_code = upper(trim(coalesce(p_code, '')));
  if sp.id is null or sp.space_type = 'personal' then raise exception 'invalid_code' using errcode = 'P0002'; end if;

  if not exists (select 1 from public.space_members where space_id = sp.id and user_id = uid) then
    if sp.space_type = 'couple' then
      select count(*) into members from public.space_members where space_id = sp.id;
      if members >= 2 then raise exception 'couple_space_full'; end if;
    end if;
    insert into public.space_members (space_id, user_id, role) values (sp.id, uid, 'member');
    update public.space_invitations set status = 'accepted', responded_at = now()
     where space_id = sp.id and invited_user_id = uid and status = 'pending';
  end if;
  return sp;
end $$;

-- Leave a shared space. Last member out deletes it; owner leaving hands ownership over.
create or replace function public.leave_space(p_space_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  sp public.spaces;
  my_role text;
  successor uuid;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into sp from public.spaces where id = p_space_id;
  select role into my_role from public.space_members where space_id = p_space_id and user_id = uid;
  if sp.id is null or my_role is null then raise exception 'not_a_member' using errcode = 'P0002'; end if;
  if sp.space_type = 'personal' then raise exception 'cannot_leave_personal_space'; end if;

  delete from public.space_members where space_id = p_space_id and user_id = uid;

  select user_id into successor from public.space_members
   where space_id = p_space_id order by joined_at asc limit 1;

  if successor is null then
    delete from public.spaces where id = p_space_id;
    return jsonb_build_object('status', 'left', 'space_deleted', true);
  end if;

  if my_role = 'owner' then
    update public.space_members set role = 'owner'
     where space_id = p_space_id and user_id = successor;
  end if;
  return jsonb_build_object('status', 'left', 'space_deleted', false);
end $$;

-- People search for the invite sheet. Never returns emails.
create or replace function public.search_profiles(p_query text)
returns table (id uuid, username text, full_name text, avatar_url text)
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  q text := lower(trim(regexp_replace(coalesce(p_query, ''), '^@', '')));
  pattern text;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if char_length(q) < 2 then return; end if;

  if position('@' in q) > 0 then
    -- exact email match only: no partial email enumeration
    return query
      select p.id, p.username, p.full_name, p.avatar_url
      from public.profiles p join auth.users u on u.id = p.id
      where lower(u.email) = q and p.id <> uid
      limit 1;
    return;
  end if;

  pattern := replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  return query
    select p.id, p.username, p.full_name, p.avatar_url
    from public.profiles p
    where p.id <> uid
      and (lower(p.username) like pattern or lower(coalesce(p.full_name, '')) like pattern)
    order by (lower(p.username) = q) desc, p.username
    limit 8;
end $$;

-- ------------------------------------------------------------------------------
-- 10. PUBLIC (anon) RPCs for /book/[username]
-- ------------------------------------------------------------------------------
create or replace function public.get_public_profile(target_username text)
returns table (username text, full_name text, avatar_url text, tagline text)
language sql stable security definer set search_path = '' as $$
  select p.username, p.full_name, p.avatar_url, p.tagline
  from public.profiles p
  where lower(p.username) = lower(trim(target_username));
$$;

-- Internal: busy windows for a user = commitments they own (any space)
-- plus anything in a couple space they belong to (a date blocks both partners).
create or replace function public.busy_windows_for(p_user uuid, p_from timestamptz, p_to timestamptz)
returns table (slot_start timestamptz, slot_end timestamptz)
language sql stable security definer set search_path = '' as $$
  select distinct c.start_time, c.end_time
  from public.commitments c
  join public.spaces s on s.id = c.space_id
  where c.start_time < p_to
    and c.end_time > p_from
    and c.status in ('locked', 'pending')
    and (
      c.user_id = p_user
      or (s.space_type = 'couple'
          and exists (select 1 from public.space_members sm
                      where sm.space_id = s.id and sm.user_id = p_user))
    )
  order by 1;
$$;

create or replace function public.get_public_busy_slots(
  target_username text,
  range_start timestamptz,
  range_end timestamptz
)
returns table (slot_start timestamptz, slot_end timestamptz, status text)
language plpgsql stable security definer set search_path = '' as $$
declare
  target_id uuid;
begin
  if range_end <= range_start then raise exception 'invalid_range'; end if;
  if range_end - range_start > interval '31 days' then raise exception 'range_too_large'; end if;

  select id into target_id from public.profiles where lower(username) = lower(trim(target_username));
  if target_id is null then return; end if;

  return query
    select b.slot_start, b.slot_end, 'BUSY'::text
    from public.busy_windows_for(target_id, range_start, range_end) b;
end $$;

-- Outside party proposes a slot. Lands as a 'pending' commitment in the target's
-- personal space; the owner approves or deletes it in the app.
create or replace function public.request_booking(
  target_username text,
  p_proposer_name text,
  p_title text,
  p_start timestamptz,
  p_end timestamptz,
  p_note text default null
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target_id uuid;
  personal_space uuid;
  recent int;
  new_id uuid;
begin
  if char_length(trim(coalesce(p_proposer_name, ''))) not between 1 and 80 then raise exception 'invalid_name'; end if;
  if char_length(trim(coalesce(p_title, ''))) not between 1 and 120 then raise exception 'invalid_title'; end if;
  if char_length(coalesce(p_note, '')) > 500 then raise exception 'note_too_long'; end if;
  if p_end <= p_start then raise exception 'invalid_range'; end if;
  if p_end - p_start > interval '12 hours' then raise exception 'too_long'; end if;
  if p_start < now() then raise exception 'in_the_past'; end if;
  if p_start > now() + interval '180 days' then raise exception 'too_far_ahead'; end if;

  select id into target_id from public.profiles where lower(username) = lower(trim(target_username));
  if target_id is null then raise exception 'user_not_found' using errcode = 'P0002'; end if;

  select s.id into personal_space from public.spaces s
   where s.created_by = target_id and s.space_type = 'personal'
   order by s.created_at asc limit 1;
  if personal_space is null then raise exception 'user_not_bookable'; end if;

  -- crude spam guard: max 20 booking requests per target per 24h
  select count(*) into recent from public.commitments
   where user_id = target_id and source = 'booking' and created_at > now() - interval '24 hours';
  if recent >= 20 then raise exception 'too_many_requests'; end if;

  if exists (select 1 from public.busy_windows_for(target_id, p_start, p_end)) then
    raise exception 'slot_unavailable';
  end if;

  insert into public.commitments
    (user_id, space_id, title, notes, start_time, end_time, status, visibility, category, source, proposer_name)
  values
    (target_id, personal_space, trim(p_title), nullif(trim(coalesce(p_note, '')), ''),
     p_start, p_end, 'pending', 'space', 'circle', 'booking', trim(p_proposer_name))
  returning id into new_id;

  return new_id;
end $$;

-- ------------------------------------------------------------------------------
-- 11. GRANTS
-- ------------------------------------------------------------------------------
revoke all on function public.create_space(text, text, text)            from public, anon;
revoke all on function public.invite_to_space(uuid, text)               from public, anon;
revoke all on function public.list_my_invitations()                     from public, anon;
revoke all on function public.respond_to_invitation(uuid, boolean)      from public, anon;
revoke all on function public.join_space_by_code(text)                  from public, anon;
revoke all on function public.leave_space(uuid)                         from public, anon;
revoke all on function public.search_profiles(text)                     from public, anon;
revoke all on function public.generate_unique_username(text)            from public, anon, authenticated;
revoke all on function public.handle_new_user()                         from public, anon, authenticated;
revoke all on function public.busy_windows_for(uuid, timestamptz, timestamptz) from public, anon, authenticated;

grant execute on function public.create_space(text, text, text)         to authenticated;
grant execute on function public.invite_to_space(uuid, text)            to authenticated;
grant execute on function public.list_my_invitations()                  to authenticated;
grant execute on function public.respond_to_invitation(uuid, boolean)   to authenticated;
grant execute on function public.join_space_by_code(text)               to authenticated;
grant execute on function public.leave_space(uuid)                      to authenticated;
grant execute on function public.search_profiles(text)                  to authenticated;

grant execute on function public.get_public_profile(text)                                       to anon, authenticated;
grant execute on function public.get_public_busy_slots(text, timestamptz, timestamptz)          to anon, authenticated;
grant execute on function public.request_booking(text, text, text, timestamptz, timestamptz, text) to anon, authenticated;

-- ------------------------------------------------------------------------------
-- 12. REALTIME (add new tables, skip ones already published)
-- ------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['commitments','restock_items','meal_plans','wishlist_items',
                           'spaces','space_members','space_invitations']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

commit;
