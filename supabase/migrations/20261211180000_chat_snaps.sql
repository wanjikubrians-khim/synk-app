-- Snaps: disappearing photos in shared space chats.
-- A snap is a normal space_messages row flagged is_snap with a photo in the
-- private "snaps" bucket. Each recipient can open it once. When every other
-- member has opened it (or after 7 days unopened) the message keeps a small
-- "Snap" placeholder and the photo file is removed from storage.
-- Strictly additive: new nullable/defaulted columns, a new bucket, new RPCs.
-- delete_space_message is redefined only to also clear the snap photo link.

begin;

-- 1. Snap columns on space_messages
alter table public.space_messages
  add column if not exists is_snap boolean not null default false,
  add column if not exists snap_path text,
  add column if not exists snap_viewed_by uuid[] not null default '{}',
  add column if not exists snap_cleared_at timestamptz;

-- A snap photo must live under {space_id}/{sender_id}/ so nobody can point
-- a message at someone else's file.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'space_messages_snap_path_owner') then
    alter table public.space_messages
      add constraint space_messages_snap_path_owner
      check (
        snap_path is null
        or (is_snap and snap_path like space_id::text || '/' || sender_id::text || '/%')
      ) not valid;
  end if;
end $$;

create index if not exists space_messages_snap_path_idx
  on public.space_messages (snap_path)
  where snap_path is not null;

-- 2. Private storage bucket for snap photos (2 MB max, images only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snaps', 'snaps', false, 2097152, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do update
  set public = false,
      file_size_limit = 2097152,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3. Storage RLS helpers (path format: {space_id}/{sender_id}/{file})
create or replace function public.can_access_snap(p_object_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[];
begin
  if (select auth.uid()) is null then
    return false;
  end if;
  parts := string_to_array(p_object_name, '/');
  if coalesce(array_length(parts, 1), 0) < 3 then
    return false;
  end if;
  if parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_space_member(parts[1]::uuid);
end $$;

create or replace function public.can_upload_snap(p_object_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  parts text[];
  sp_id uuid;
begin
  if uid is null then
    return false;
  end if;
  parts := string_to_array(p_object_name, '/');
  if coalesce(array_length(parts, 1), 0) < 3 then
    return false;
  end if;
  if parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  if parts[2] <> uid::text then
    return false;
  end if;
  sp_id := parts[1]::uuid;
  return public.is_space_member(sp_id)
    and exists (
      select 1 from public.spaces s
      where s.id = sp_id and s.space_type in ('couple', 'circle')
    );
end $$;

-- The sender can always remove their own file. Other members can remove it
-- only once no message points at it any more (opened by everyone / expired).
create or replace function public.can_delete_snap(p_object_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  parts text[];
begin
  if uid is null then
    return false;
  end if;
  parts := string_to_array(p_object_name, '/');
  if coalesce(array_length(parts, 1), 0) < 3 then
    return false;
  end if;
  if parts[2] = uid::text then
    return true;
  end if;
  if parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return public.is_space_member(parts[1]::uuid)
    and not exists (
      select 1 from public.space_messages m where m.snap_path = p_object_name
    );
end $$;

revoke all on function public.can_access_snap(text) from public, anon;
revoke all on function public.can_upload_snap(text) from public, anon;
revoke all on function public.can_delete_snap(text) from public, anon;
grant execute on function public.can_access_snap(text) to authenticated;
grant execute on function public.can_upload_snap(text) to authenticated;
grant execute on function public.can_delete_snap(text) to authenticated;

drop policy if exists snaps_select on storage.objects;
drop policy if exists snaps_insert on storage.objects;
drop policy if exists snaps_delete on storage.objects;

create policy snaps_select on storage.objects
  for select to authenticated
  using (bucket_id = 'snaps' and public.can_access_snap(name));

create policy snaps_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'snaps' and public.can_upload_snap(name));

create policy snaps_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'snaps' and public.can_delete_snap(name));

-- 4. Open a snap (recipients only, once each).
-- Returns {status, path, cleanup}. cleanup=true means everyone has now seen
-- it and the caller should remove the file from storage.
create or replace function public.open_space_snap(p_message_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  msg public.space_messages;
  viewers uuid[];
  pending_count integer;
  old_path text;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into msg from public.space_messages where id = p_message_id for update;
  if msg.id is null or not msg.is_snap then
    raise exception 'Snap not found';
  end if;
  if not public.is_space_member(msg.space_id) then
    raise exception 'Not a member of this space';
  end if;
  if msg.sender_id = uid then
    raise exception 'You cannot open your own snap';
  end if;
  if msg.snap_path is null or msg.deleted_at is not null then
    return jsonb_build_object('status', 'gone', 'path', null, 'cleanup', false);
  end if;
  if uid = any(msg.snap_viewed_by) then
    return jsonb_build_object('status', 'already_opened', 'path', null, 'cleanup', false);
  end if;

  viewers := array_append(msg.snap_viewed_by, uid);

  select count(*) into pending_count
    from public.space_members sm
   where sm.space_id = msg.space_id
     and sm.user_id <> msg.sender_id
     and not (sm.user_id = any(viewers));

  old_path := msg.snap_path;

  if pending_count = 0 then
    update public.space_messages
       set snap_viewed_by = viewers,
           snap_path = null,
           snap_cleared_at = now()
     where id = p_message_id;
    return jsonb_build_object('status', 'opened', 'path', old_path, 'cleanup', true);
  end if;

  update public.space_messages
     set snap_viewed_by = viewers
   where id = p_message_id;
  return jsonb_build_object('status', 'opened', 'path', old_path, 'cleanup', false);
end $$;

-- 5. Expire snaps left unopened for 7 days. Any member can trigger it; it
-- returns the photo paths that are now safe to remove from storage.
create or replace function public.expire_space_snaps(p_space_id uuid)
returns text[]
language plpgsql security definer set search_path = ''
as $$
declare
  paths text[];
begin
  if (select auth.uid()) is null then
    raise exception 'Not authenticated';
  end if;
  if not public.is_space_member(p_space_id) then
    raise exception 'Not a member of this space';
  end if;

  with expired as (
    select m.id, m.snap_path
      from public.space_messages m
     where m.space_id = p_space_id
       and m.snap_path is not null
       and m.created_at < now() - interval '7 days'
     for update
  ), cleared as (
    update public.space_messages m
       set snap_path = null,
           snap_cleared_at = now()
      from expired e
     where m.id = e.id
    returning e.snap_path
  )
  select coalesce(array_agg(snap_path), '{}') into paths from cleared;

  return paths;
end $$;

revoke all on function public.open_space_snap(uuid) from public, anon;
revoke all on function public.expire_space_snaps(uuid) from public, anon;
grant execute on function public.open_space_snap(uuid) to authenticated;
grant execute on function public.expire_space_snaps(uuid) to authenticated;

-- 6. "Delete for everyone" also drops the snap photo link
create or replace function public.delete_space_message(p_message_id uuid)
returns public.space_messages
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  msg public.space_messages;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into msg from public.space_messages where id = p_message_id for update;
  if msg.id is null then
    raise exception 'Message not found';
  end if;
  if msg.sender_id <> uid then
    raise exception 'You can only delete your own messages';
  end if;
  if msg.deleted_at is not null then
    return msg;
  end if;

  update public.space_messages
     set content = 'This message was deleted',
         deleted_at = now(),
         audio_path = null,
         audio_duration = null,
         snap_path = null,
         snap_cleared_at = case when msg.is_snap then now() else snap_cleared_at end,
         commitment_id = null,
         reactions = '{}'::jsonb
   where id = p_message_id
  returning * into msg;

  return msg;
end $$;

revoke all on function public.delete_space_message(uuid) from public, anon;
grant execute on function public.delete_space_message(uuid) to authenticated;

-- 7. Snaps cannot be edited
create or replace function public.edit_space_message(p_message_id uuid, p_content text)
returns public.space_messages
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  clean text := trim(coalesce(p_content, ''));
  msg public.space_messages;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  if char_length(clean) < 1 or char_length(clean) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;

  select * into msg from public.space_messages where id = p_message_id for update;
  if msg.id is null then
    raise exception 'Message not found';
  end if;
  if msg.sender_id <> uid then
    raise exception 'You can only edit your own messages';
  end if;
  if msg.deleted_at is not null then
    raise exception 'This message was deleted';
  end if;
  if msg.audio_path is not null then
    raise exception 'Voice notes cannot be edited';
  end if;
  if msg.is_snap then
    raise exception 'Snaps cannot be edited';
  end if;
  if msg.created_at < now() - interval '15 minutes' then
    raise exception 'Messages can only be edited within 15 minutes of sending';
  end if;

  if msg.content = clean then
    return msg;
  end if;

  update public.space_messages
     set content = clean,
         edited_at = now()
   where id = p_message_id
  returning * into msg;

  return msg;
end $$;

revoke all on function public.edit_space_message(uuid, text) from public, anon;
grant execute on function public.edit_space_message(uuid, text) to authenticated;

commit;
