begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_sandboxes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null unique references public.team_projects (id) on delete cascade,
  provider text not null default 'vercel' check (provider in ('vercel')),
  provider_name text not null unique check (char_length(provider_name) between 3 and 80),
  region text not null check (char_length(region) between 2 and 20),
  repo text not null check (repo ~ '^[a-z0-9_.-]+/[a-z0-9_.-]+$'),
  share_session_id text references public.share_sessions (id) on delete set null,
  state text not null default 'creating'
    check (state in ('creating', 'installing', 'starting', 'running', 'warning', 'stopping', 'stopped', 'failed', 'deleted')),
  failed_stage text check (char_length(failed_stage) <= 60),
  base_sha text check (char_length(base_sha) <= 64),
  lock_hash text check (char_length(lock_hash) <= 80),
  host_version text not null check (char_length(host_version) <= 40),
  provider_session_id text,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  stopped_at timestamptz,
  last_activity_at timestamptz,
  last_activity_by uuid references auth.users (id) on delete set null,
  deadline_at timestamptz,
  prewarmed_at timestamptz,
  snapshot_bytes bigint check (snapshot_bytes >= 0)
);

create table if not exists public.cloud_sandbox_sessions (
  provider_session_id text primary key,
  sandbox_id uuid not null references public.cloud_sandboxes (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  project_id uuid not null references public.team_projects (id) on delete cascade,
  started_at timestamptz not null,
  stopped_at timestamptz,
  stop_reason text check (stop_reason in ('requested', 'snapshot', 'timeout', 'exited', 'error', 'budget', 'cap', 'abuse', 'orphan', 'kill')),
  duration_ms bigint check (duration_ms >= 0),
  active_cpu_ms bigint check (active_cpu_ms >= 0),
  ingress_bytes bigint check (ingress_bytes >= 0),
  egress_bytes bigint check (egress_bytes >= 0),
  cost_micros bigint not null default 0 check (cost_micros >= 0),
  cost_is_worst_case boolean not null default true,
  reconciled_at timestamptz
);

create index if not exists cloud_sandboxes_org_idx on public.cloud_sandboxes (org_id, state);
create index if not exists cloud_sandboxes_created_by_idx on public.cloud_sandboxes (created_by);
create index if not exists cloud_sandboxes_last_activity_by_idx on public.cloud_sandboxes (last_activity_by);
create index if not exists cloud_sandboxes_share_idx on public.cloud_sandboxes (share_session_id);
create index if not exists cloud_sandboxes_live_idx on public.cloud_sandboxes (deadline_at) where state in ('running', 'warning');
create index if not exists cloud_sandbox_sessions_sandbox_idx on public.cloud_sandbox_sessions (sandbox_id);
create index if not exists cloud_sandbox_sessions_org_idx on public.cloud_sandbox_sessions (org_id, started_at);
create index if not exists cloud_sandbox_sessions_project_idx on public.cloud_sandbox_sessions (project_id, started_at);

alter table public.cloud_sandboxes enable row level security;
alter table public.cloud_sandbox_sessions enable row level security;

revoke all on public.cloud_sandboxes from anon, authenticated;
revoke all on public.cloud_sandbox_sessions from anon, authenticated;

grant select on public.cloud_sandboxes to authenticated;
grant select on public.cloud_sandbox_sessions to authenticated;

drop policy if exists cloud_sandboxes_read on public.cloud_sandboxes;
create policy cloud_sandboxes_read on public.cloud_sandboxes for select
  using (org_id in (select public.auth_org_ids()));

drop policy if exists cloud_sandbox_sessions_read on public.cloud_sandbox_sessions;
create policy cloud_sandbox_sessions_read on public.cloud_sandbox_sessions for select
  using (org_id in (select public.auth_org_ids()));

commit;
