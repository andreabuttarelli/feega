begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table public.billing_store_subscriptions (
  org_id uuid primary key references public.orgs (id) on delete cascade,
  store text not null,
  product_id text not null,
  original_transaction_id text not null,
  status text not null,
  period_type text not null default '',
  expires_at timestamptz,
  cancel_at_period_end boolean not null default false,
  billing_issue_at timestamptz,
  last_event_id text not null,
  last_event_at_ms bigint not null,
  updated_at timestamptz not null default now()
);

alter table public.billing_store_subscriptions enable row level security;

create policy billing_store_subscriptions_select on public.billing_store_subscriptions
  for select to authenticated
  using (org_id in (select public.auth_org_ids()));

revoke all on public.billing_store_subscriptions from public, anon, authenticated;
grant select on public.billing_store_subscriptions to authenticated;
grant select, insert, update, delete on public.billing_store_subscriptions to service_role;

commit;
