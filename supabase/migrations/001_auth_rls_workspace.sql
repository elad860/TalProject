-- Run after enabling Auth. Requires: quotes.user_id (nullable for legacy rows).

-- --- quotes: ownership column ---
alter table public.quotes add column if not exists user_id uuid references auth.users (id) on delete cascade;

drop policy if exists "Allow anon full access to quotes" on public.quotes;

create policy "quotes_select_own"
  on public.quotes for select
  to authenticated
  using (auth.uid() = user_id);

create policy "quotes_insert_own"
  on public.quotes for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "quotes_update_own"
  on public.quotes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "quotes_delete_own"
  on public.quotes for delete
  to authenticated
  using (auth.uid() = user_id);

-- --- dashboard workspace (auto-save calculator state) ---
create table if not exists public.dashboard_workspace (
  user_id uuid primary key references auth.users (id) on delete cascade,
  client_name text not null default '',
  current_scenario jsonb not null default '{}',
  optimal_scenario jsonb not null default '{}',
  efficiency jsonb not null default '{}',
  getting_started_seen boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.dashboard_workspace enable row level security;

create policy "workspace_select_own"
  on public.dashboard_workspace for select
  to authenticated
  using (auth.uid() = user_id);

create policy "workspace_insert_own"
  on public.dashboard_workspace for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "workspace_update_own"
  on public.dashboard_workspace for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
