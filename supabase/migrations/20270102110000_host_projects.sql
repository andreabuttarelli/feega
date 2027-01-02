begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.host_projects (
  host_id text primary key references public.hosts (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  projects jsonb not null default '[]'::jsonb check (jsonb_typeof(projects) = 'array'),
  updated_at timestamptz not null default now()
);

create index if not exists host_projects_org_idx on public.host_projects (org_id);

alter table public.host_projects enable row level security;

revoke all on public.host_projects from anon, authenticated;
grant select on public.host_projects to authenticated;
grant select, insert, update, delete on public.host_projects to service_role;

drop policy if exists host_projects_read on public.host_projects;
create policy host_projects_read on public.host_projects for select to authenticated
  using (
    org_id in (select public.auth_org_ids())
    and exists (
      select 1
      from public.hosts host
      where host.id = host_projects.host_id
        and host.org_id = host_projects.org_id
        and host.owner_user_id = (select auth.uid())
        and host.revoked_at is null
    )
  );

commit;
