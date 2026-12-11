-- WhatsApp-style message editing and "delete for everyone".
-- Only the sender can edit (within 15 minutes, text messages only) or delete.
-- Deleting keeps the row as a "This message was deleted" placeholder so replies
-- and the conversation flow stay intact; content, voice note link, tagged plan
-- and reactions are cleared.
-- Strictly additive: two nullable columns and two RPCs. Existing rows unchanged.

alter table public.space_messages
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz;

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
         commitment_id = null,
         reactions = '{}'::jsonb
   where id = p_message_id
  returning * into msg;

  return msg;
end $$;

revoke all on function public.edit_space_message(uuid, text) from public, anon;
revoke all on function public.delete_space_message(uuid) from public, anon;
grant execute on function public.edit_space_message(uuid, text) to authenticated;
grant execute on function public.delete_space_message(uuid) to authenticated;
