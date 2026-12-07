-- Budget Planner with automatic live cost calculation.
-- Strictly additive and safe for existing onboarded users.

create table if not exists public.budget_plans (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 80),
  budget_limit numeric not null default 0 check (budget_limit >= 0),
  created_at timestamptz not null default now()
);

create index if not exists budget_plans_space_idx
  on public.budget_plans (space_id, created_at desc);

create table if not exists public.budget_items (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.budget_plans(id) on delete cascade,
  space_id uuid not null references public.spaces(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  unit_cost numeric not null default 0 check (unit_cost >= 0),
  quantity numeric not null default 1 check (quantity > 0),
  is_paid boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists budget_items_budget_idx
  on public.budget_items (budget_id, created_at asc);

create index if not exists budget_items_space_idx
  on public.budget_items (space_id);

alter table public.budget_plans enable row level security;
alter table public.budget_items enable row level security;

drop policy if exists budget_plans_select on public.budget_plans;
drop policy if exists budget_plans_insert on public.budget_plans;
drop policy if exists budget_plans_update on public.budget_plans;
drop policy if exists budget_plans_delete on public.budget_plans;

create policy budget_plans_select on public.budget_plans
  for select to authenticated
  using (public.is_space_member(space_id));

create policy budget_plans_insert on public.budget_plans
  for insert to authenticated
  with check (
    public.is_space_member(space_id)
    and (created_by is null or created_by = (select auth.uid()))
  );

create policy budget_plans_update on public.budget_plans
  for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

create policy budget_plans_delete on public.budget_plans
  for delete to authenticated
  using (public.is_space_member(space_id));

drop policy if exists budget_items_select on public.budget_items;
drop policy if exists budget_items_insert on public.budget_items;
drop policy if exists budget_items_update on public.budget_items;
drop policy if exists budget_items_delete on public.budget_items;

create policy budget_items_select on public.budget_items
  for select to authenticated
  using (public.is_space_member(space_id));

create policy budget_items_insert on public.budget_items
  for insert to authenticated
  with check (public.is_space_member(space_id));

create policy budget_items_update on public.budget_items
  for update to authenticated
  using (public.is_space_member(space_id))
  with check (public.is_space_member(space_id));

create policy budget_items_delete on public.budget_items
  for delete to authenticated
  using (public.is_space_member(space_id));

do $$
declare
  t text;
begin
  foreach t in array array['budget_plans', 'budget_items']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
