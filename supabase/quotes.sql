create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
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

alter table public.quotes enable row level security;

create policy "Allow anon full access to quotes"
on public.quotes
for all
to anon
using (true)
with check (true);
