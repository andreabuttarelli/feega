begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.credit_ledger
  add column if not exists month_part integer not null default 0,
  add column if not exists month_expires_at timestamptz;

alter table public.credit_ledger drop constraint if exists credit_ledger_month_part_check;
alter table public.credit_ledger
  add constraint credit_ledger_month_part_check check (month_part >= 0 and month_part <= amount) not valid;

create or replace function public.monthly_credits_ends_at(_org_id uuid) returns timestamptz
  language sql stable security definer set search_path = '' as $$
  select min(expires_at)
    from public.credit_ledger
    where org_id = _org_id and kind = 'grant' and source = 'monthly_credits' and expires_at > now();
$$;

create or replace function public.monthly_credits_left(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(0,
    coalesce((select sum(amount) from public.credit_ledger
      where org_id = _org_id and kind = 'grant' and source = 'monthly_credits' and expires_at > now()), 0)
    - coalesce((select sum(month_part) from public.credit_ledger
      where org_id = _org_id and kind = 'debit' and month_expires_at > now()), 0)
  )::integer;
$$;

create or replace function public.credit_total_net(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case
    when kind = 'grant' then amount
    else -(amount - case when month_expires_at <= now() then month_part else 0 end)
  end), 0)::integer
  from public.credit_ledger
  where org_id = _org_id and (kind = 'debit' or expires_at is null or expires_at > now());
$$;

create or replace function public.credit_purchased_net(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select (
    coalesce(sum(amount) filter (
      where kind = 'grant'
        and source in ('one_time_purchase', 'subscription_renewal', 'monthly_credits')
        and (expires_at is null or expires_at > now())
    ), 0)
    - coalesce(sum(amount - case when month_expires_at <= now() then month_part else 0 end) filter (
      where kind = 'debit' and source in ('ai_usage', 'refund')
    ), 0)
  )::integer
  from public.credit_ledger
  where org_id = _org_id;
$$;

create or replace function public.ai_spendable(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(0, least(public.credit_total_net(_org_id), public.credit_purchased_net(_org_id)))::integer;
$$;

revoke execute on function public.monthly_credits_ends_at(uuid) from public, anon, authenticated;
revoke execute on function public.monthly_credits_left(uuid) from public, anon, authenticated;
revoke execute on function public.credit_total_net(uuid) from public, anon, authenticated;
revoke execute on function public.credit_purchased_net(uuid) from public, anon, authenticated;
revoke execute on function public.ai_spendable(uuid) from public, anon, authenticated;
grant execute on function public.ai_spendable(uuid) to service_role;

create or replace function public.org_credit_buckets(_org_id uuid) returns table (monthly integer, extra integer, monthly_ends_at timestamptz, monthly_total integer, machine_used integer, ai_used integer)
  language sql stable security definer set search_path = '' as $$
  select
    public.monthly_credits_left(_org_id),
    greatest(0, public.credit_total_net(_org_id) - public.monthly_credits_left(_org_id))::integer,
    public.monthly_credits_ends_at(_org_id),
    coalesce((select sum(amount) from public.credit_ledger
      where org_id = _org_id and kind = 'grant' and source = 'monthly_credits' and expires_at > now()), 0)::integer,
    coalesce((select sum(amount) from public.credit_ledger
      where org_id = _org_id and kind = 'debit' and source = 'ai_usage' and note = 'Feega machine' and created_at >= date_trunc('month', now())), 0)::integer,
    coalesce((select sum(amount) from public.credit_ledger
      where org_id = _org_id and kind = 'debit' and source = 'ai_usage' and note <> 'Feega machine' and created_at >= date_trunc('month', now())), 0)::integer
  where auth.role() = 'service_role' or _org_id in (select public.auth_org_ids());
$$;

revoke execute on function public.org_credit_buckets(uuid) from public, anon;
grant execute on function public.org_credit_buckets(uuid) to authenticated, service_role;

create or replace function public.settle_ai_credits(_request_id text, _millicredits integer) returns integer
  language plpgsql security definer set search_path = '' as $$
declare
  _org uuid;
  _status text;
  _model text;
  _carried integer;
  _total integer;
  _whole integer;
  _taken integer;
  _month integer;
begin
  if _millicredits is null or _millicredits < 0 then
    raise exception 'settle_ai_credits: cost must not be negative';
  end if;

  select org_id into _org from public.ai_request_holds where request_id = _request_id;
  if _org is null then
    raise exception 'settle_ai_credits: unknown request';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org::text, 0));

  select status, model into _status, _model from public.ai_request_holds where request_id = _request_id for update;
  if _status <> 'open' then
    return 0;
  end if;

  insert into public.ai_usage_carry (org_id) values (_org) on conflict (org_id) do nothing;
  select millicredits into _carried from public.ai_usage_carry where org_id = _org for update;

  _total := _carried + _millicredits;
  _whole := _total / 1000;
  _taken := least(_whole, public.ai_spendable(_org));
  _month := least(_taken, public.monthly_credits_left(_org));

  if _taken > 0 then
    insert into public.credit_ledger (org_id, kind, source, amount, month_part, month_expires_at, request_id, note)
    values (_org, 'debit', 'ai_usage', _taken, _month, case when _month > 0 then public.monthly_credits_ends_at(_org) end, _request_id, 'Feega ' || _model);
  end if;

  update public.ai_usage_carry set millicredits = _total % 1000 where org_id = _org;
  update public.ai_request_holds set status = 'settled', millicredits = _millicredits, closed_at = now() where request_id = _request_id;

  return _taken;
end; $$;

revoke execute on function public.settle_ai_credits(text, integer) from public, anon, authenticated;
grant execute on function public.settle_ai_credits(text, integer) to service_role;

create or replace function public.grant_monthly_credits(_org_id uuid, _credits integer, _invoice_id text, _period_end timestamptz) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare
  _rows integer;
begin
  if _credits is null or _credits <= 0 then
    raise exception 'grant_monthly_credits: credits must be positive';
  end if;
  if coalesce(_invoice_id, '') = '' then
    raise exception 'grant_monthly_credits: invoice id is required';
  end if;
  if _period_end is null or _period_end <= now() then
    return false;
  end if;

  insert into public.credit_ledger (org_id, kind, source, amount, stripe_event_id, stripe_invoice_id, expires_at)
  values (_org_id, 'grant', 'monthly_credits', _credits, 'invoice:' || _invoice_id, _invoice_id, _period_end)
  on conflict (stripe_event_id) do nothing;

  get diagnostics _rows = row_count;

  return _rows = 1;
end; $$;

revoke execute on function public.grant_monthly_credits(uuid, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.grant_monthly_credits(uuid, integer, text, timestamptz) to service_role;

create or replace function public.revoke_monthly_credits(_invoice_id text, _refunded integer, _paid integer) returns integer
  language plpgsql security definer set search_path = '' as $$
declare
  _org uuid;
  _granted integer;
  _ends timestamptz;
  _target integer;
  _already integer;
  _take integer;
begin
  if _paid is null or _paid <= 0 or _refunded is null or _refunded <= 0 then
    return 0;
  end if;

  select org_id, amount, expires_at into _org, _granted, _ends
    from public.credit_ledger
    where stripe_invoice_id = _invoice_id and kind = 'grant' and source = 'monthly_credits';
  if _org is null then
    return 0;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org::text, 0));

  if _ends <= now() then
    return 0;
  end if;

  _target := (_granted::bigint * least(_refunded, _paid) / _paid)::integer;

  select coalesce(sum(amount), 0)::integer into _already
    from public.credit_ledger
    where org_id = _org and kind = 'debit' and source = 'refund' and stripe_invoice_id = _invoice_id;

  _take := least(_target - _already, public.monthly_credits_left(_org));
  if _take <= 0 then
    return 0;
  end if;

  insert into public.credit_ledger (org_id, kind, source, amount, month_part, month_expires_at, stripe_invoice_id, note)
  values (_org, 'debit', 'refund', _take, _take, public.monthly_credits_ends_at(_org), _invoice_id, 'Refund of monthly credits');

  return _take;
end; $$;

revoke execute on function public.revoke_monthly_credits(text, integer, integer) from public, anon, authenticated;
grant execute on function public.revoke_monthly_credits(text, integer, integer) to service_role;

commit;
