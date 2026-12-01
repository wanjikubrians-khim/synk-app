-- ==============================================================================
-- SYNK MIGRATION: chat message replies (reply_to_id) and seen receipts (seen_at)
-- Purely additive & idempotent. Safe for already-onboarded users and live data.
-- ==============================================================================

begin;

alter table public.space_messages
  add column if not exists reply_to_id uuid references public.space_messages(id) on delete set null,
  add column if not exists seen_at timestamptz,
  add column if not exists seen_by uuid references public.profiles(id) on delete set null;

create index if not exists space_messages_reply_idx
  on public.space_messages (reply_to_id)
  where reply_to_id is not null;

create index if not exists space_messages_unseen_idx
  on public.space_messages (space_id, sender_id)
  where seen_at is null;

-- Ensure realtime broadcasts full row changes (including seen_at updates and deletes)
alter table public.space_messages replica identity full;

-- Enforce that any replied-to message belongs to the same shared space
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
        where c.id = commitment_id
          and c.space_id = space_messages.space_id
          and c.visibility <> 'private'
      )
    )
    and (
      reply_to_id is null
      or exists (
        select 1 from public.space_messages m
        where m.id = reply_to_id
          and m.space_id = space_messages.space_id
      )
    )
  );

-- Safe RPC for marking incoming messages in a space as seen (prevents editing content)
create or replace function public.mark_space_messages_seen(p_space_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  updated_count integer := 0;
begin
  if uid is null or not public.is_space_member(p_space_id) then
    return 0;
  end if;

  update public.space_messages
     set seen_at = now(),
         seen_by = uid
   where space_id = p_space_id
     and sender_id <> uid
     and seen_at is null;

  get diagnostics updated_count = row_count;
  return updated_count;
end $$;

revoke all on function public.mark_space_messages_seen(uuid) from public, anon;
grant execute on function public.mark_space_messages_seen(uuid) to authenticated;

commit;
