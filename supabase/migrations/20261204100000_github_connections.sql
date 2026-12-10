set lock_timeout = '5s';
set statement_timeout = '30s';

create table if not exists public.github_connections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  github_user_id bigint not null,
  login text not null check (char_length(login) between 1 and 80),
  avatar_url text,
  installation_ids bigint[] not null default '{}' check (cardinality(installation_ids) <= 100),
  sealed_grant text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.github_connections enable row level security;

revoke all on public.github_connections from anon, authenticated;

grant select (user_id, github_user_id, login, avatar_url, installation_ids, connected_at)
  on public.github_connections to authenticated;

drop policy if exists github_connections_own_select on public.github_connections;
create policy github_connections_own_select on public.github_connections
  for select to authenticated
  using (user_id = auth.uid());
