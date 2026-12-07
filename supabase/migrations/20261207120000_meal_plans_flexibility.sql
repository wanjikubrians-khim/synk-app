-- Fix overly restrictive meal_type check constraint on meal_plans
-- and add additive support for multi-day leftover prep and eating-out slots.
-- Strictly backward-compatible with all existing meal_plans rows.

do $$
declare
  c record;
begin
  -- Drop any existing check constraint referencing meal_type so brunch, supper, prep, custom slots work
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.meal_plans'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%meal_type%'
  loop
    execute format('alter table public.meal_plans drop constraint if exists %I', c.conname);
  end loop;
end $$;

alter table public.meal_plans
  add constraint meal_plans_meal_type_len_check
  check (char_length(trim(meal_type)) between 1 and 40) not valid;

alter table public.meal_plans
  add column if not exists is_leftover boolean not null default false,
  add column if not exists is_eating_out boolean not null default false,
  add column if not exists batch_id uuid;

create index if not exists meal_plans_batch_idx
  on public.meal_plans (batch_id)
  where batch_id is not null;
