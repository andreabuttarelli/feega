begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.site_pairings (
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  origin text not null check (origin ~ '^https?://[^/]+$' and char_length(origin) <= 255),
  repo text not null check (repo ~ '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' and char_length(repo) <= 140),
  branch text not null check (char_length(branch) between 1 and 200),
  updated_at timestamptz not null default now(),
  primary key (user_id, origin)
);

create index if not exists site_pairings_org_idx on public.site_pairings (org_id);

alter table public.site_pairings enable row level security;

revoke all on public.site_pairings from anon;

drop policy if exists site_pairings_own on public.site_pairings;
create policy site_pairings_own on public.site_pairings
  for all to authenticated
  using (user_id = (select auth.uid()) and org_id in (select public.auth_org_ids()))
  with check (user_id = (select auth.uid()) and org_id in (select public.auth_org_ids()));

commit;
