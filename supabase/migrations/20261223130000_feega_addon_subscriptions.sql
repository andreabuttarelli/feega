begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.addon_kind_of_metadata(_metadata jsonb) returns text
  language sql immutable set search_path = '' as $$
  select case when _metadata->>'feega_kind' in ('ai_credits', 'compute') then _metadata->>'feega_kind' end;
$$;

create or replace function public.addon_kind(_raw jsonb) returns text
  language sql immutable set search_path = '' as $$
  select coalesce(
    public.addon_kind_of_metadata(_raw->'metadata'),
    (
      select case
        when i->'price'->>'lookup_key' like 'feega_credits_%' then 'ai_credits'
        when i->'price'->>'lookup_key' like 'feega_compute_%' then 'compute'
      end
      from jsonb_array_elements(coalesce(_raw->'items'->'data', '[]'::jsonb)) i
      where i->'price'->>'lookup_key' like 'feega_credits_%'
         or i->'price'->>'lookup_key' like 'feega_compute_%'
      limit 1
    )
  );
$$;

create or replace function public.addon_kind_of_invoice(_raw jsonb) returns text
  language sql immutable set search_path = '' as $$
  select public.addon_kind_of_metadata(coalesce(
    _raw->'parent'->'subscription_details'->'metadata',
    _raw->'subscription_details'->'metadata'
  ));
$$;

drop trigger if exists trg_link_org_to_subscription on stripe.subscriptions;
create trigger trg_link_org_to_subscription
  after insert or update on stripe.subscriptions
  for each row
  when (public.addon_kind(NEW._raw_data) is null)
  execute function public.link_org_to_stripe_subscription();

drop trigger if exists trg_grant_from_invoice on stripe.invoices;
create trigger trg_grant_from_invoice
  after insert or update on stripe.invoices
  for each row
  when (public.addon_kind_of_invoice(NEW._raw_data) is null)
  execute function public.grant_credits_from_stripe_invoice();

create or replace view public.billing_subscriptions with (security_invoker = false) as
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
  and public.addon_kind(s._raw_data) is null
  and (auth.role() = 'service_role' or o.id in (select public.auth_org_ids()))
order by o.id, (o.stripe_subscription_id = s.id) desc nulls last, s.created desc;

create or replace view public.billing_addon_subscriptions with (security_invoker = false) as
select distinct on (o.id, k.kind)
  o.id as org_id,
  k.kind,
  s.id,
  s.customer as customer_id,
  s.status,
  s.items->'data'->0->>'id' as item_id,
  s.items->'data'->0->'price'->>'id' as price_id,
  s.items->'data'->0->'price'->>'lookup_key' as price_lookup_key,
  s.items->'data'->0->'price'->>'currency' as currency,
  s.items->'data'->0->'price'->'recurring'->>'interval' as billing_interval,
  coalesce((s.items->'data'->0->>'quantity')::int, 1) as item_quantity,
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
  (
    select p._raw_data->>'lookup_key'
    from stripe.prices p
    where p.id = (
      select coalesce(ph->'items'->0->'price'->>'id', ph->'items'->0->>'price')
      from stripe.subscription_schedules sc, jsonb_array_elements(sc.phases) ph
      where sc.id = s.schedule and (ph->>'start_date')::bigint > extract(epoch from now())
      order by (ph->>'start_date')::bigint
      limit 1
    )
  ) as pending_lookup_key,
  s._last_synced_at as synced_at
from stripe.subscriptions s
cross join lateral (select public.addon_kind(s._raw_data) as kind) k
join public.orgs o on o.stripe_customer_id = s.customer
where k.kind is not null
  and s.status not in ('canceled', 'incomplete_expired')
  and (auth.role() = 'service_role' or o.id in (select public.auth_org_ids()))
order by o.id, k.kind, s.created desc;

revoke all on public.billing_addon_subscriptions from public, anon;
grant select on public.billing_addon_subscriptions to authenticated, service_role;

commit;
