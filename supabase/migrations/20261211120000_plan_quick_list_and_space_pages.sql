-- 1. Let a plan (commitment) point at a Quick List in the same space.
--    Quick Lists are identified by list_name inside a space, so we store the name.
-- 2. Let a space owner hide pages (Quick Lists, Restock, Meals, Goals, Budget)
--    that make no sense for that space (e.g. Meals in a friends hangout space).
-- Strictly additive: nullable / defaulted columns only, no existing rows change meaning.

alter table public.commitments
  add column if not exists quick_list_name text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'commitments_quick_list_name_len') then
    alter table public.commitments add constraint commitments_quick_list_name_len
      check (quick_list_name is null or char_length(trim(quick_list_name)) between 1 and 60);
  end if;
end $$;

alter table public.spaces
  add column if not exists hidden_pages text[] not null default '{}';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'spaces_hidden_pages_valid') then
    alter table public.spaces add constraint spaces_hidden_pages_valid
      check (hidden_pages <@ array['quick_lists','restock','meals','goals','budget']::text[]);
  end if;
end $$;
