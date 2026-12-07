-- Add optional dates (start_date, end_date) and optional commitment_id link to budget_plans.
-- Strictly additive and safe for existing onboarded users.

alter table public.budget_plans
  add column if not exists start_date date,
  add column if not exists end_date date,
  add column if not exists commitment_id uuid references public.commitments(id) on delete set null;

create index if not exists budget_plans_commitment_idx
  on public.budget_plans (commitment_id)
  where commitment_id is not null;
