-- ==============================================================================
-- SYNK MIGRATION: private space messages, personal notes, and notifications
-- Purely additive & idempotent. Safe for already-onboarded users and live data.
-- ==============================================================================

begin;

-- ------------------------------------------------------------------------------
-- 1. SPACE MESSAGES (Private to members of a couple or friend circle space)
-- ------------------------------------------------------------------------------
create table if not exists public.space_messages (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists space_messages_space_created_idx
  on public.space_messages (space_id, created_at desc);

alter table public.space_messages enable row level security;

drop policy if exists space_messages_select on public.space_messages;
drop policy if exists space_messages_insert on public.space_messages;
drop policy if exists space_messages_delete on public.space_messages;

create policy space_messages_select on public.space_messages
  for select to authenticated
  using (public.is_space_member(space_id));

create policy space_messages_insert on public.space_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_space_member(space_id)
    and exists (
      select 1 from public.spaces s
      where s.id = space_id and s.space_type in ('couple', 'circle')
    )
  );

create policy space_messages_delete on public.space_messages
  for delete to authenticated
  using (sender_id = (select auth.uid()));

-- ------------------------------------------------------------------------------
-- 2. PERSONAL NOTES (Strictly private to the owning user; never shared)
-- ------------------------------------------------------------------------------
create table if not exists public.personal_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  content text not null default '' check (char_length(content) <= 20000),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists personal_notes_user_updated_idx
  on public.personal_notes (user_id, is_pinned desc, updated_at desc);

alter table public.personal_notes enable row level security;

drop policy if exists personal_notes_select on public.personal_notes;
drop policy if exists personal_notes_insert on public.personal_notes;
drop policy if exists personal_notes_update on public.personal_notes;
drop policy if exists personal_notes_delete on public.personal_notes;

create policy personal_notes_select on public.personal_notes
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy personal_notes_insert on public.personal_notes
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy personal_notes_update on public.personal_notes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy personal_notes_delete on public.personal_notes
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------------------
-- 3. NOTIFICATIONS (Strictly private to the recipient; created by triggers)
-- ------------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in ('message', 'invite', 'plan', 'booking', 'restock', 'goal', 'system')),
  title text not null check (char_length(title) between 1 and 200),
  body text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, is_read, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists notifications_select on public.notifications;
drop policy if exists notifications_update on public.notifications;
drop policy if exists notifications_delete on public.notifications;

create policy notifications_select on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy notifications_delete on public.notifications
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- ------------------------------------------------------------------------------
-- 4. NOTIFICATION TRIGGERS (SECURITY DEFINER with fixed search_path)
-- ------------------------------------------------------------------------------
create or replace function public.notify_on_space_message()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  sender_name text;
  sp_name text;
begin
  select coalesce(nullif(trim(p.full_name), ''), '@' || p.username, 'Someone')
    into sender_name
    from public.profiles p
   where p.id = new.sender_id;

  select s.name into sp_name
    from public.spaces s
   where s.id = new.space_id;

  insert into public.notifications (user_id, space_id, actor_id, type, title, body)
  select
    sm.user_id,
    new.space_id,
    new.sender_id,
    'message',
    left(coalesce(sender_name, 'Someone') || ' sent a message in ' || coalesce(sp_name, 'your space'), 200),
    left(trim(new.content), 160)
  from public.space_members sm
  where sm.space_id = new.space_id
    and sm.user_id <> new.sender_id;

  return new;
end $$;

create or replace function public.notify_on_space_invitation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  inviter_name text;
  sp_name text;
begin
  if new.status <> 'pending' then
    return new;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), '@' || p.username, 'Someone')
    into inviter_name
    from public.profiles p
   where p.id = new.invited_by;

  select s.name into sp_name
    from public.spaces s
   where s.id = new.space_id;

  insert into public.notifications (user_id, space_id, actor_id, type, title, body)
  values (
    new.invited_user_id,
    new.space_id,
    new.invited_by,
    'invite',
    left(coalesce(inviter_name, 'Someone') || ' invited you to ' || coalesce(sp_name, 'a space'), 200),
    'Open Notifications to accept or decline.'
  );

  return new;
end $$;

create or replace function public.notify_on_commitment()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor_name text;
  sp_name text;
begin
  if new.source = 'booking' then
    insert into public.notifications (user_id, space_id, actor_id, type, title, body)
    values (
      new.user_id,
      new.space_id,
      null,
      'booking',
      left(coalesce(nullif(trim(new.proposer_name), ''), 'Someone') || ' requested a time slot', 200),
      left(new.title, 160)
    );
    return new;
  end if;

  if new.visibility = 'private' then
    return new;
  end if;

  select coalesce(nullif(trim(p.full_name), ''), '@' || p.username, 'Someone')
    into actor_name
    from public.profiles p
   where p.id = new.user_id;

  select s.name into sp_name
    from public.spaces s
   where s.id = new.space_id;

  insert into public.notifications (user_id, space_id, actor_id, type, title, body)
  select
    sm.user_id,
    new.space_id,
    new.user_id,
    'plan',
    left(coalesce(actor_name, 'Someone') || ' added a plan in ' || coalesce(sp_name, 'your space'), 200),
    left(new.title, 160)
  from public.space_members sm
  where sm.space_id = new.space_id
    and sm.user_id <> new.user_id;

  return new;
end $$;

revoke all on function public.notify_on_space_message()    from public, anon, authenticated;
revoke all on function public.notify_on_space_invitation() from public, anon, authenticated;
revoke all on function public.notify_on_commitment()       from public, anon, authenticated;

drop trigger if exists trg_notify_space_message    on public.space_messages;
drop trigger if exists trg_notify_space_invitation on public.space_invitations;
drop trigger if exists trg_notify_commitment       on public.commitments;

create trigger trg_notify_space_message
  after insert on public.space_messages
  for each row execute function public.notify_on_space_message();

create trigger trg_notify_space_invitation
  after insert on public.space_invitations
  for each row execute function public.notify_on_space_invitation();

create trigger trg_notify_commitment
  after insert on public.commitments
  for each row execute function public.notify_on_commitment();

-- ------------------------------------------------------------------------------
-- 5. REALTIME (idempotent publication update)
-- ------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['space_messages', 'personal_notes', 'notifications']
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
