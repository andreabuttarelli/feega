begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_machine_projects (
  id uuid primary key default gen_random_uuid(),
  sandbox_id uuid not null references public.cloud_sandboxes (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  state text not null default 'creating'
    check (state in ('creating', 'installing', 'starting', 'running', 'warning', 'stopping', 'stopped', 'failed', 'deleted')),
  failed_stage text check (char_length(failed_stage) <= 60),
  base_sha text check (char_length(base_sha) <= 64),
  head_sha text check (char_length(head_sha) <= 64),
  app_dir text check (char_length(app_dir) <= 200),
  share_session_id text references public.share_sessions (id) on delete set null,
  port integer not null check (port between 4702 and 4799),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  stopped_at timestamptz,
  last_activity_at timestamptz
);

create unique index if not exists cloud_machine_projects_sandbox_project_key
  on public.cloud_machine_projects (sandbox_id, project_id);
create unique index if not exists cloud_machine_projects_sandbox_port_key
  on public.cloud_machine_projects (sandbox_id, port);
create unique index if not exists cloud_machine_projects_share_key
  on public.cloud_machine_projects (share_session_id) where share_session_id is not null;
create index if not exists cloud_machine_projects_project_idx
  on public.cloud_machine_projects (project_id);
create index if not exists cloud_machine_projects_org_idx
  on public.cloud_machine_projects (org_id);

alter table public.cloud_machine_projects enable row level security;

revoke all on public.cloud_machine_projects from anon, authenticated;
grant select on public.cloud_machine_projects to authenticated;

drop policy if exists cloud_machine_projects_read on public.cloud_machine_projects;
create policy cloud_machine_projects_read on public.cloud_machine_projects for select
  using (org_id in (select public.auth_org_ids()));

drop policy if exists cloud_machine_projects_personal on public.cloud_machine_projects;
create policy cloud_machine_projects_personal on public.cloud_machine_projects as restrictive for select
  using (exists (
    select 1
    from public.cloud_sandboxes sandbox
    join public.team_projects project on project.id = sandbox.project_id
    where sandbox.id = cloud_machine_projects.sandbox_id
      and project.personal_of = (select auth.uid())
  ));

commit;
