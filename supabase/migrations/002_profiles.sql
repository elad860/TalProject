-- Profiles linked to auth.users; row created automatically on signup via trigger (works with email confirmation).

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  office_name text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Row creation: trigger only (no insert policy for users)

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, office_name)
  values (
    new.id,
    coalesce(trim(new.raw_user_meta_data->>'full_name'), ''),
    coalesce(trim(new.raw_user_meta_data->>'office_name'), '')
  )
  on conflict (id) do update
    set full_name = excluded.full_name,
        office_name = excluded.office_name,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;

create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.handle_new_user_profile();
