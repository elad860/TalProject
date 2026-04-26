create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade,
  client_name text not null,
  monthly_gross_salary numeric not null default 0,
  monthly_overhead numeric not null default 0,
  hours_per_month numeric not null default 0,
  profit_multiplier numeric not null default 0,
  hourly_cost numeric not null default 0,
  annual_classifications numeric not null default 0,
  annual_bank_rows numeric not null default 0,
  annual_credit_card_rows numeric not null default 0,
  annual_vat_reports numeric not null default 0,
  annual_pnl_reports numeric not null default 0,
  portfolio_exempt_qty numeric not null default 0,
  portfolio_independent_qty numeric not null default 0,
  portfolio_companies_qty numeric not null default 0,
  portfolio_independent_report_qty numeric not null default 0,
  portfolio_salaries_qty numeric not null default 0,
  portfolio_net_monthly_hours numeric not null default 0,
  portfolio_gross_monthly_hours numeric not null default 0,
  portfolio_annual_hours numeric not null default 0,
  total_time_minutes numeric not null default 0,
  annual_gross_cost numeric not null default 0,
  total_hours numeric not null default 0,
  final_quote numeric not null default 0
);

alter table public.quotes add column if not exists monthly_gross_salary numeric not null default 0;
alter table public.quotes add column if not exists monthly_overhead numeric not null default 0;
alter table public.quotes add column if not exists hours_per_month numeric not null default 0;
alter table public.quotes add column if not exists profit_multiplier numeric not null default 0;
alter table public.quotes add column if not exists hourly_cost numeric not null default 0;
alter table public.quotes add column if not exists portfolio_exempt_qty numeric not null default 0;
alter table public.quotes add column if not exists portfolio_independent_qty numeric not null default 0;
alter table public.quotes add column if not exists portfolio_companies_qty numeric not null default 0;
alter table public.quotes add column if not exists portfolio_independent_report_qty numeric not null default 0;
alter table public.quotes add column if not exists portfolio_salaries_qty numeric not null default 0;
alter table public.quotes add column if not exists portfolio_net_monthly_hours numeric not null default 0;
alter table public.quotes add column if not exists portfolio_gross_monthly_hours numeric not null default 0;
alter table public.quotes add column if not exists portfolio_annual_hours numeric not null default 0;
alter table public.quotes add column if not exists total_time_minutes numeric not null default 0;
alter table public.quotes add column if not exists annual_gross_cost numeric not null default 0;
alter table public.quotes add column if not exists user_id uuid references auth.users(id) on delete cascade;
create index if not exists quotes_user_id_idx on public.quotes(user_id);

alter table public.quotes enable row level security;

drop policy if exists "Allow anon full access to quotes" on public.quotes;
drop policy if exists "quotes_select_own" on public.quotes;
drop policy if exists "quotes_insert_own" on public.quotes;
drop policy if exists "quotes_update_own" on public.quotes;
drop policy if exists "quotes_delete_own" on public.quotes;

create policy "quotes_select_own"
on public.quotes
for select
to authenticated
using (user_id = auth.uid());

create policy "quotes_insert_own"
on public.quotes
for insert
to authenticated
with check (user_id = auth.uid());

create policy "quotes_update_own"
on public.quotes
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create policy "quotes_delete_own"
on public.quotes
for delete
to authenticated
using (user_id = auth.uid());
