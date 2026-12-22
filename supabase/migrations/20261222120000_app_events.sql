begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.app_subscriptions (
  host_id text not null references public.hosts (id) on delete cascade,
  routine_id text not null check (routine_id ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  org_id uuid not null references public.orgs (id) on delete cascade,
  toolkit text not null check (toolkit ~ '^[a-z0-9_]{1,64}$'),
  slug text not null check (slug ~ '^[A-Z0-9_]{1,128}$'),
  config jsonb not null default '{}'::jsonb,
  config_key text not null,
  created_at timestamptz not null default now(),
  primary key (host_id, routine_id)
);

create table if not exists public.app_triggers (
  trigger_id text primary key,
  org_id uuid not null references public.orgs (id) on delete cascade,
  toolkit text not null,
  slug text not null,
  config_key text not null,
  connected_account_id text not null,
  created_at timestamptz not null default now(),
  unique (org_id, toolkit, slug, config_key)
);

create index if not exists app_subscriptions_org_idx on public.app_subscriptions (org_id);
create index if not exists app_triggers_org_idx on public.app_triggers (org_id);

alter table public.app_subscriptions enable row level security;
alter table public.app_triggers enable row level security;

create policy app_subscriptions_read on public.app_subscriptions for select
  using (org_id in (select public.auth_org_ids()));

create policy app_triggers_read on public.app_triggers for select
  using (org_id in (select public.auth_org_ids()));

alter table public.routine_events drop constraint if exists routine_events_kind_check;
alter table public.routine_events add constraint routine_events_kind_check check (kind in ('webhook', 'github', 'app'));

commit;
