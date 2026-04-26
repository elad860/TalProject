-- Optional JSON for calculator UI settings (time waste %, current price, etc.)
alter table public.dashboard_workspace
  add column if not exists settings jsonb not null default '{}';
