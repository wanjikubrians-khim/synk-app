-- Add WhatsApp-style emoji reactions to shared space messages.
-- Strictly additive and safe for existing onboarded users.

alter table public.space_messages
  add column if not exists reactions jsonb not null default '{}'::jsonb;

create or replace function public.toggle_message_reaction(
  p_message_id uuid,
  p_emoji text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_uid_text text;
  v_emoji text := trim(coalesce(p_emoji, ''));
  v_space_id uuid;
  v_reactions jsonb;
  v_users jsonb;
  v_new_users jsonb;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if char_length(v_emoji) < 1 or char_length(v_emoji) > 16 then
    raise exception 'Invalid emoji';
  end if;

  select space_id, coalesce(reactions, '{}'::jsonb)
    into v_space_id, v_reactions
  from public.space_messages
  where id = p_message_id
  for update;

  if v_space_id is null then
    raise exception 'Message not found';
  end if;

  if not public.is_space_member(v_space_id, v_uid) then
    raise exception 'Not authorized';
  end if;

  v_uid_text := v_uid::text;
  v_users := coalesce(v_reactions -> v_emoji, '[]'::jsonb);

  if v_users ? v_uid_text then
    select coalesce(jsonb_agg(val), '[]'::jsonb)
      into v_new_users
    from jsonb_array_elements_text(v_users) as val
    where val <> v_uid_text;

    if jsonb_array_length(v_new_users) = 0 then
      v_reactions := v_reactions - v_emoji;
    else
      v_reactions := jsonb_set(v_reactions, array[v_emoji], v_new_users, true);
    end if;
  else
    v_new_users := v_users || to_jsonb(v_uid_text);
    v_reactions := jsonb_set(v_reactions, array[v_emoji], v_new_users, true);
  end if;

  update public.space_messages
     set reactions = v_reactions
   where id = p_message_id;

  return v_reactions;
end;
$$;

revoke all on function public.toggle_message_reaction(uuid, text) from public;
grant execute on function public.toggle_message_reaction(uuid, text) to authenticated;
