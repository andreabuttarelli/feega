begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table public.page_shares (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  title text not null check (char_length(title) between 1 and 120),
  html text not null check (octet_length(html) between 1 and 1000000),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index page_shares_owner_open_idx on public.page_shares (owner_user_id) where revoked_at is null;

alter table public.page_shares enable row level security;

create policy page_shares_select on public.page_shares
  for select to authenticated
  using (org_id in (select public.auth_org_ids()) and owner_user_id = auth.uid());

create policy page_shares_insert on public.page_shares
  for insert to authenticated
  with check (org_id in (select public.auth_org_ids()) and owner_user_id = auth.uid());

create policy page_shares_update on public.page_shares
  for update to authenticated
  using (org_id in (select public.auth_org_ids()) and owner_user_id = auth.uid())
  with check (org_id in (select public.auth_org_ids()) and owner_user_id = auth.uid());

revoke all on public.page_shares from public, anon, authenticated;
grant select, insert, update on public.page_shares to authenticated;
grant select on public.page_shares to service_role;

commit;
