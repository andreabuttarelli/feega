begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

drop table if exists public.stripe_webhook_events;

create view public.billing_subscriptions with (security_invoker = false) as
select distinct on (o.id)
  o.id as org_id,
  s.id,
  s.customer as customer_id,
  s.status,
  s.items->'data'->0->>'id' as item_id,
  s.items->'data'->0->'price'->>'id' as price_id,
  s.items->'data'->0->'price'->>'lookup_key' as price_lookup_key,
  s.items->'data'->0->'price'->>'currency' as currency,
  s.items->'data'->0->'price'->'recurring'->>'interval' as billing_interval,
  coalesce((s.items->'data'->0->>'quantity')::int, 1) as item_quantity,
  (select coalesce(sum(coalesce((i->>'quantity')::int, 1)), 0)::int from jsonb_array_elements(s.items->'data') i) as editors,
  to_timestamp(s.trial_end) as trial_end,
  to_timestamp(s.cancel_at) as cancel_at,
  s.cancel_at_period_end,
  to_timestamp(coalesce(s.current_period_end, (s.items->'data'->0->>'current_period_end')::bigint)) as period_end,
  (
    select to_timestamp(coalesce((v.status_transitions->>'finalized_at')::bigint, v.created))
    from stripe.invoices v
    where v.id = s.latest_invoice and s.status = 'past_due'
  ) as payment_failed_at,
  s.schedule as schedule_id,
  (
    select coalesce(ph->'items'->0->'price'->>'id', ph->'items'->0->>'price')
    from stripe.subscription_schedules sc, jsonb_array_elements(sc.phases) ph
    where sc.id = s.schedule and (ph->>'start_date')::bigint > extract(epoch from now())
    order by (ph->>'start_date')::bigint
    limit 1
  ) as pending_price_id,
  s._last_synced_at as synced_at
from stripe.subscriptions s
join public.orgs o on o.stripe_customer_id = s.customer or o.stripe_subscription_id = s.id
where s.status not in ('canceled', 'incomplete_expired')
  and (auth.role() = 'service_role' or o.id in (select public.auth_org_ids()))
order by o.id, (o.stripe_subscription_id = s.id) desc nulls last, s.created desc;

revoke all on public.billing_subscriptions from public, anon;
grant select on public.billing_subscriptions to authenticated, service_role;

create view public.billing_signals with (security_invoker = false) as
select o.id as org_id, 'payment_failed'::text as kind, s.latest_invoice as ref, 0::numeric as amount, null::text as currency
from stripe.subscriptions s
join public.orgs o on o.stripe_customer_id = s.customer
where s.status = 'past_due' and s.latest_invoice is not null
union all
select o.id, 'trial_ending', s.id || ':' || s.trial_end, 0, null
from stripe.subscriptions s
join public.orgs o on o.stripe_customer_id = s.customer
where s.status = 'trialing'
  and s.trial_end between extract(epoch from now()) and extract(epoch from now() + interval '3 days')
union all
select o.id, 'revenue', i.id, i.amount_paid / 100.0, i.currency
from stripe.invoices i
join public.orgs o on o.stripe_customer_id = i.customer
where i.status = 'paid' and i.amount_paid > 0
  and i.created > extract(epoch from now() - interval '7 days');

revoke all on public.billing_signals from public, anon, authenticated;
grant select on public.billing_signals to service_role;

create table public.billing_signals_sent (
  kind text not null,
  ref text not null,
  org_id uuid not null references public.orgs (id) on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (kind, ref)
);

alter table public.billing_signals_sent enable row level security;

revoke all on public.billing_signals_sent from public, anon, authenticated;

insert into public.billing_signals_sent (kind, ref, org_id)
select kind, ref, org_id from public.billing_signals
on conflict do nothing;

commit;
