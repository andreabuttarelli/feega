begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.site_publishes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  origin text not null check (origin ~ '^https?://[^/]+$' and char_length(origin) <= 255),
  commit_sha text not null check (commit_sha ~ '^[0-9a-f]{40}$'),
  parent_sha text not null check (parent_sha ~ '^[0-9a-f]{40}$'),
  paths text[] not null check (cardinality(paths) between 1 and 200),
  message text not null check (char_length(message) <= 500),
  published_by uuid references auth.users (id) on delete set null,
  published_by_name text not null default '' check (char_length(published_by_name) <= 200),
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  undone_by uuid references auth.users (id) on delete set null
);

create index if not exists site_publishes_site_idx on public.site_publishes (org_id, origin, created_at desc);
create index if not exists site_publishes_published_by_idx on public.site_publishes (published_by);
create index if not exists site_publishes_undone_by_idx on public.site_publishes (undone_by);

alter table public.site_publishes enable row level security;

revoke all on public.site_publishes from anon, authenticated;
grant select, insert, update on public.site_publishes to authenticated;

drop policy if exists site_publishes_read on public.site_publishes;
create policy site_publishes_read on public.site_publishes
  for select to authenticated
  using (org_id in (select public.auth_studio_org_ids()));

drop policy if exists site_publishes_write on public.site_publishes;
create policy site_publishes_write on public.site_publishes
  for insert to authenticated
  with check (org_id in (select public.auth_studio_org_ids()));

drop policy if exists site_publishes_undo on public.site_publishes;
create policy site_publishes_undo on public.site_publishes
  for update to authenticated
  using (org_id in (select public.auth_studio_org_ids()))
  with check (org_id in (select public.auth_studio_org_ids()));

commit;
