-- Add list_date column to quick_shopping_items so users can maintain separate
-- lists per day (e.g., Supermarket today vs Supermarket tomorrow).
-- Strictly additive and backward-compatible.

alter table public.quick_shopping_items
  add column if not exists list_date date;

update public.quick_shopping_items
   set list_date = coalesce(list_date, (created_at at time zone 'utc')::date, current_date)
 where list_date is null;

alter table public.quick_shopping_items
  alter column list_date set default current_date,
  alter column list_date set not null;

create index if not exists quick_shopping_space_date_idx
  on public.quick_shopping_items (space_id, list_date desc, created_at asc);
