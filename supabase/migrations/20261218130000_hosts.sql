begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.hosts (
  id text primary key check (id ~ '^[a-z2-7]{10}$'),
  org_id uuid not null references public.orgs (id) on delete cascade,
  owner_user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  kind text not null default 'own' check (kind in ('own', 'cloud')),
  public_key text,
  platform text,
  version text,
  shared boolean not null default true,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.host_members (
  host_id text not null references public.hosts (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('viewer', 'editor')),
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (host_id, user_id)
);

create index if not exists hosts_org_idx on public.hosts (org_id);
create index if not exists hosts_owner_idx on public.hosts (owner_user_id);
create index if not exists host_members_org_idx on public.host_members (org_id);
create index if not exists host_members_user_idx on public.host_members (user_id);

alter table public.hosts enable row level security;
alter table public.host_members enable row level security;

create policy hosts_read on public.hosts for select
  using (org_id in (select public.auth_org_ids()));
create policy hosts_insert on public.hosts for insert
  with check (org_id in (select public.auth_editor_org_ids()) and owner_user_id = auth.uid());
create policy hosts_update on public.hosts for update
  using (org_id in (select public.auth_org_ids()) and (owner_user_id = auth.uid() or org_id in (select public.auth_admin_org_ids())))
  with check (org_id in (select public.auth_org_ids()) and (owner_user_id = auth.uid() or org_id in (select public.auth_admin_org_ids())));

create policy host_members_read on public.host_members for select
  using (org_id in (select public.auth_org_ids()));
create policy host_members_join on public.host_members for insert
  with check (
    org_id in (select public.auth_org_ids())
    and user_id = auth.uid()
    and exists (select 1 from public.hosts h where h.id = host_id and h.org_id = org_id and h.revoked_at is null)
  );
create policy host_members_manage on public.host_members for update
  using (
    org_id in (select public.auth_org_ids())
    and exists (select 1 from public.hosts h where h.id = host_id and (h.owner_user_id = auth.uid() or h.org_id in (select public.auth_admin_org_ids())))
  )
  with check (
    org_id in (select public.auth_org_ids())
    and exists (select 1 from public.hosts h where h.id = host_id and (h.owner_user_id = auth.uid() or h.org_id in (select public.auth_admin_org_ids())))
  );

commit;
