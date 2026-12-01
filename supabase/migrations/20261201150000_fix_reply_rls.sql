-- ==============================================================================
-- SYNK MIGRATION: fix reply_to_id column shadowing in space_messages_insert RLS
-- Uses a SECURITY DEFINER helper so reply_to_id is never shadowed by the inner
-- subquery on space_messages. Safe and idempotent.
-- ==============================================================================

begin;

create or replace function public.is_message_in_space(p_message_id uuid, p_space_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.space_messages
    where id = p_message_id and space_id = p_space_id
  );
$$;

revoke all on function public.is_message_in_space(uuid, uuid) from public, anon;
grant execute on function public.is_message_in_space(uuid, uuid) to authenticated;

drop policy if exists space_messages_insert on public.space_messages;

create policy space_messages_insert on public.space_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.is_space_member(space_id)
    and exists (
      select 1 from public.spaces s
      where s.id = space_id and s.space_type in ('couple', 'circle')
    )
    and (
      commitment_id is null
      or exists (
        select 1 from public.commitments c
        where c.id = space_messages.commitment_id
          and c.space_id = space_messages.space_id
          and c.visibility <> 'private'
      )
    )
    and (
      reply_to_id is null
      or public.is_message_in_space(reply_to_id, space_id)
    )
  );

commit;
