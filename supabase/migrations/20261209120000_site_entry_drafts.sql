begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.site_entry_drafts (
  org_id uuid not null references public.orgs (id) on delete cascade,
  origin text not null check (origin ~ '^https?://[^/]+$' and char_length(origin) <= 255),
  path text not null check (char_length(path) between 1 and 500),
  op text not null check (op in ('write', 'create', 'remove')),
  text text not null default '' check (char_length(text) <= 1000000),
  updated_by uuid references auth.users (id) on delete set null,
  updated_by_name text not null default '' check (char_length(updated_by_name) <= 200),
  updated_at timestamptz not null default now(),
  primary key (org_id, origin, path)
);

create index if not exists site_entry_drafts_updated_by_idx on public.site_entry_drafts (updated_by);

alter table public.site_entry_drafts enable row level security;

revoke all on public.site_entry_drafts from anon, authenticated;
grant select, insert, update, delete on public.site_entry_drafts to authenticated;

drop policy if exists site_entry_drafts_read on public.site_entry_drafts;
create policy site_entry_drafts_read on public.site_entry_drafts
  for select to authenticated
  using (org_id in (select public.auth_studio_org_ids()));

drop policy if exists site_entry_drafts_write on public.site_entry_drafts;
create policy site_entry_drafts_write on public.site_entry_drafts
  for all to authenticated
  using (org_id in (select public.auth_studio_org_ids()))
  with check (org_id in (select public.auth_studio_org_ids()));

commit;
