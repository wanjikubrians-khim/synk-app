-- ==============================================================================
-- SYNK MIGRATION: allow space messages to tag/reference a planned event
-- Purely additive & idempotent. Safe for already-onboarded users and live data.
-- ==============================================================================

begin;

alter table public.space_messages
  add column if not exists commitment_id uuid references public.commitments(id) on delete set null;

create index if not exists space_messages_commitment_idx
  on public.space_messages (commitment_id)
  where commitment_id is not null;

-- Ensure any tagged event belongs to the same shared space and is not private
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
  );

commit;
