begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.routine_hooks (
  hook_id text primary key check (hook_id ~ '^hk_[A-Za-z0-9_-]{22}$'),
  host_id text not null references public.hosts (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  routine_id text not null check (routine_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  created_at timestamptz not null default now(),
  unique (host_id, routine_id)
);

create table if not exists public.routine_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs (id) on delete cascade,
  host_id text not null references public.hosts (id) on delete cascade,
  hook_id text not null references public.routine_hooks (hook_id) on delete cascade,
  routine_id text not null,
  kind text not null check (kind in ('webhook', 'github')),
  event text,
  action text,
  payload jsonb not null default '{}'::jsonb,
  dedupe_key text not null check (char_length(dedupe_key) between 1 and 200),
  received_at timestamptz not null default now(),
  delivered_at timestamptz,
  unique (hook_id, dedupe_key)
);

create index if not exists routine_hooks_org_idx on public.routine_hooks (org_id);
create index if not exists routine_events_org_idx on public.routine_events (org_id);
create index if not exists routine_events_host_waiting_idx on public.routine_events (host_id, received_at) where delivered_at is null;
create index if not exists routine_events_delivered_idx on public.routine_events (delivered_at) where delivered_at is not null;

alter table public.routine_hooks enable row level security;
alter table public.routine_events enable row level security;

create policy routine_hooks_read on public.routine_hooks for select
  using (org_id in (select public.auth_admin_org_ids()));

create policy routine_events_read on public.routine_events for select
  using (org_id in (select public.auth_admin_org_ids()));

commit;
