begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.stripe_webhook_events (
  id text primary key,
  type text not null,
  org_id uuid references public.orgs (id) on delete cascade,
  received_at timestamptz not null default now()
);

create index if not exists stripe_webhook_events_org_idx on public.stripe_webhook_events (org_id);
create index if not exists stripe_webhook_events_received_idx on public.stripe_webhook_events (received_at);

alter table public.stripe_webhook_events enable row level security;

revoke all on public.stripe_webhook_events from public, anon, authenticated;

commit;
