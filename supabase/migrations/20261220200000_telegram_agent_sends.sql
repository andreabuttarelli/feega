begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table public.telegram_agent_sends (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  host_id text not null references public.hosts (id) on delete cascade,
  project text not null,
  agent text not null,
  chars integer not null,
  sent_at timestamptz not null default now()
);

create index telegram_agent_sends_window_idx on public.telegram_agent_sends (host_id, project, agent, sent_at desc);

alter table public.telegram_agent_sends enable row level security;

revoke all on public.telegram_agent_sends from public, anon, authenticated;
grant select, insert, delete on public.telegram_agent_sends to service_role;

commit;
