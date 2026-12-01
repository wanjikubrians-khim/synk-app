-- ==============================================================================
-- SYNK MIGRATION: private voice notes in space messages + private storage bucket
-- Purely additive & idempotent. Safe for already-onboarded users and live data.
-- ==============================================================================

begin;

-- 1. Add optional audio metadata columns to space_messages
alter table public.space_messages
  add column if not exists audio_path text,
  add column if not exists audio_duration integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'space_messages_audio_duration_check') then
    alter table public.space_messages
      add constraint space_messages_audio_duration_check
      check (audio_duration is null or audio_duration between 0 and 600) not valid;
  end if;
end $$;

-- 2. Private storage bucket for voice notes (5 MB max per note, audio MIME types only)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-notes',
  'voice-notes',
  false,
  5242880,
  array[
    'audio/webm',
    'audio/webm;codecs=opus',
    'audio/mp4',
    'audio/mpeg',
    'audio/ogg',
    'audio/ogg;codecs=opus',
    'audio/wav',
    'audio/aac',
    'audio/x-m4a'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = excluded.allowed_mime_types;

-- 3. Safe helper functions for Storage RLS (path format: {space_id}/{sender_id}/{file})
create or replace function public.can_access_voice_note(p_object_name text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  parts text[];
  sp_id uuid;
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
  sp_id := parts[1]::uuid;
  return public.is_space_member(sp_id);
end $$;

create or replace function public.can_upload_voice_note(p_object_name text)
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

create or replace function public.can_delete_voice_note(p_object_name text)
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
  return parts[2] = uid::text;
end $$;

revoke all on function public.can_access_voice_note(text) from public, anon;
revoke all on function public.can_upload_voice_note(text) from public, anon;
revoke all on function public.can_delete_voice_note(text) from public, anon;
grant execute on function public.can_access_voice_note(text) to authenticated;
grant execute on function public.can_upload_voice_note(text) to authenticated;
grant execute on function public.can_delete_voice_note(text) to authenticated;

-- 4. Storage RLS policies for voice-notes bucket
drop policy if exists voice_notes_select on storage.objects;
drop policy if exists voice_notes_insert on storage.objects;
drop policy if exists voice_notes_delete on storage.objects;

create policy voice_notes_select on storage.objects
  for select to authenticated
  using (bucket_id = 'voice-notes' and public.can_access_voice_note(name));

create policy voice_notes_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'voice-notes' and public.can_upload_voice_note(name));

create policy voice_notes_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'voice-notes' and public.can_delete_voice_note(name));

commit;
