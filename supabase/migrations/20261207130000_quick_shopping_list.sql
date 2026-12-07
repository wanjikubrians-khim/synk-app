-- Quick Shopping Lists (separate from recurring Home Restock)
-- Allows drafting rough supermarket, town run, or gift shopping lists.
-- Strictly additive and safe for existing onboarded users.

create table if not exists public.quick_shopping_items (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  list_name text not null default 'Supermarket' check (char_length(trim(list_name)) between 1 and 60),
  title text not null check (char_length(trim(title)) between 1 and 160),
  quantity text,
  note text,
  is_checked boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists quick_shopping_space_idx
  on public.quick_shopping_items (space_id, created_at desc);

alter table public.quick_shopping_items enable row level security;

drop policy if exists quick_shopping_select on public.quick_shopping_items;
drop policy if exists quick_shopping_insert on public.quick_shopping_items;
drop policy if exists quick_shopping_update on public.quick_shopping_items;
drop policy if exists quick_shopping_delete on public.quick_shopping_items;

create policy quick_shopping_select on public.quick_shopping_items
  for select to authenticated
  using (public.is_space_member(space_id));

create policy quick_shopping_insert on public.quick_shopping_items
  for insert to authenticated
  with check (
    public.is_space_member(space_id)
    and (added_by is null or added_by = (select auth.uid()))
  );

create policy quick_shopping_update on public.quick_shopping_items
  for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

create policy quick_shopping_delete on public.quick_shopping_items
  for delete to authenticated
  using (public.is_space_member(space_id));

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'quick_shopping_items'
  ) then
    alter publication supabase_realtime add table public.quick_shopping_items;
  end if;
end $$;
