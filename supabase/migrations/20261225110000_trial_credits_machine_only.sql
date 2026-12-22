begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.credit_ledger
  add column if not exists trial_part integer not null default 0,
  add column if not exists trial_expires_at timestamptz;

alter table public.credit_ledger drop constraint if exists credit_ledger_source_check;
alter table public.credit_ledger
  add constraint credit_ledger_source_check check (source in ('subscription_renewal', 'one_time_purchase', 'promo', 'manual', 'refund', 'ai_usage', 'social_seat', 'monthly_credits', 'trial_credits')) not valid;

alter table public.credit_ledger drop constraint if exists credit_ledger_trial_part_check;
alter table public.credit_ledger
  add constraint credit_ledger_trial_part_check check (trial_part >= 0 and trial_part + month_part <= amount) not valid;

create or replace function public.trial_credits_left(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(0,
    coalesce((select sum(amount) from public.credit_ledger
      where org_id = _org_id and kind = 'grant' and source = 'trial_credits' and expires_at > now()), 0)
    - coalesce((select sum(trial_part) from public.credit_ledger
      where org_id = _org_id and kind = 'debit' and trial_expires_at > now()), 0)
  )::integer;
$$;

create or replace function public.trial_credits_ends_at(_org_id uuid) returns timestamptz
  language sql stable security definer set search_path = '' as $$
  select min(expires_at)
    from public.credit_ledger
    where org_id = _org_id and kind = 'grant' and source = 'trial_credits' and expires_at > now();
$$;

create or replace function public.credit_total_net(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select coalesce(sum(case
    when kind = 'grant' then amount
    else -(amount
      - case when month_expires_at <= now() then month_part else 0 end
      - case when trial_expires_at <= now() then trial_part else 0 end)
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
    - coalesce(sum(amount - trial_part - case when month_expires_at <= now() then month_part else 0 end) filter (
      where kind = 'debit' and source in ('ai_usage', 'refund')
    ), 0)
  )::integer
  from public.credit_ledger
  where org_id = _org_id;
$$;

create or replace function public.machine_spendable(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(0, least(public.credit_total_net(_org_id), public.credit_purchased_net(_org_id) + public.trial_credits_left(_org_id)))::integer;
$$;

create or replace function public.credit_spendable(_org_id uuid, _model text) returns integer
  language sql stable security definer set search_path = '' as $$
  select case when _model = 'machine' then public.machine_spendable(_org_id) else public.ai_spendable(_org_id) end;
$$;

revoke execute on function public.trial_credits_left(uuid) from public, anon, authenticated;
revoke execute on function public.trial_credits_ends_at(uuid) from public, anon, authenticated;
revoke execute on function public.credit_total_net(uuid) from public, anon, authenticated;
revoke execute on function public.credit_purchased_net(uuid) from public, anon, authenticated;
revoke execute on function public.machine_spendable(uuid) from public, anon, authenticated;
revoke execute on function public.credit_spendable(uuid, text) from public, anon, authenticated;
grant execute on function public.credit_spendable(uuid, text) to service_role;

create or replace function public.reserve_ai_credits(
  _org_id uuid,
  _user_id uuid,
  _request_id text,
  _model text,
  _reserve integer,
  _org_per_minute integer,
  _org_per_day integer,
  _user_per_minute integer,
  _user_per_day integer
) returns table (outcome text, reserved integer)
  language plpgsql security definer set search_path = '' as $$
declare
  _held integer;
begin
  if _reserve is null or _reserve <= 0 then
    raise exception 'reserve_ai_credits: reserve must be positive';
  end if;
  if coalesce(_request_id, '') = '' then
    raise exception 'reserve_ai_credits: request id is required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org_id::text, 0));

  if (select count(*) from public.ai_request_holds where org_id = _org_id and created_at > now() - interval '1 minute') >= _org_per_minute then
    return query select 'org_minute'::text, 0;
    return;
  end if;
  if (select count(*) from public.ai_request_holds where org_id = _org_id and created_at > now() - interval '1 day') >= _org_per_day then
    return query select 'org_day'::text, 0;
    return;
  end if;
  if _user_id is not null then
    if (select count(*) from public.ai_request_holds where user_id = _user_id and created_at > now() - interval '1 minute') >= _user_per_minute then
      return query select 'user_minute'::text, 0;
      return;
    end if;
    if (select count(*) from public.ai_request_holds where user_id = _user_id and created_at > now() - interval '1 day') >= _user_per_day then
      return query select 'user_day'::text, 0;
      return;
    end if;
  end if;

  select coalesce(sum(h.reserved), 0)::integer into _held
    from public.ai_request_holds h
    where h.org_id = _org_id and h.status = 'open';

  if public.credit_spendable(_org_id, _model) - _held < _reserve then
    if _model <> 'machine' and public.trial_credits_left(_org_id) > 0 then
      return query select 'trial_only'::text, 0;
      return;
    end if;

    return query select 'insufficient'::text, 0;
    return;
  end if;

  insert into public.ai_request_holds (request_id, org_id, user_id, model, reserved)
  values (_request_id, _org_id, _user_id, _model, _reserve);

  return query select 'ok'::text, _reserve;
end; $$;

revoke execute on function public.reserve_ai_credits(uuid, uuid, text, text, integer, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_credits(uuid, uuid, text, text, integer, integer, integer, integer, integer) to service_role;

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
  _trial integer;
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
  _taken := least(_whole, public.credit_spendable(_org, _model));
  _trial := case when _model = 'machine' then least(_taken, public.trial_credits_left(_org)) else 0 end;
  _month := least(_taken - _trial, public.monthly_credits_left(_org));

  if _taken > 0 then
    insert into public.credit_ledger (org_id, kind, source, amount, month_part, month_expires_at, trial_part, trial_expires_at, request_id, note)
    values (_org, 'debit', 'ai_usage', _taken, _month, case when _month > 0 then public.monthly_credits_ends_at(_org) end, _trial, case when _trial > 0 then public.trial_credits_ends_at(_org) end, _request_id, 'Feega ' || _model);
  end if;

  update public.ai_usage_carry set millicredits = _total % 1000 where org_id = _org;
  update public.ai_request_holds set status = 'settled', millicredits = _millicredits, closed_at = now() where request_id = _request_id;

  return _taken;
end; $$;

revoke execute on function public.settle_ai_credits(text, integer) from public, anon, authenticated;
grant execute on function public.settle_ai_credits(text, integer) to service_role;

create or replace function public.debit_credits(_org_id uuid, _amount integer, _request_id text) returns integer
  language plpgsql security definer set search_path = '' as $$
declare
  _taken integer;
  _earlier integer;
  _balance integer;
begin
  if _amount is null or _amount <= 0 then
    raise exception 'debit_credits: amount must be positive';
  end if;
  if coalesce(_request_id, '') = '' then
    raise exception 'debit_credits: request id is required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org_id::text, 0));

  select amount into _earlier from public.credit_ledger where request_id = _request_id;
  if found then
    return _earlier;
  end if;

  select coalesce(sum(case when kind = 'grant' then amount else -amount end), 0)::integer - public.trial_credits_left(_org_id)
    into _balance
    from public.credit_ledger
    where org_id = _org_id;

  _taken := least(_amount, greatest(_balance, 0));
  if _taken = 0 then
    return 0;
  end if;

  insert into public.credit_ledger (org_id, kind, source, amount, request_id, note)
  values (_org_id, 'debit', 'ai_usage', _taken, _request_id, 'Feega model request');

  return _taken;
end; $$;

revoke execute on function public.debit_credits(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.debit_credits(uuid, integer, text) to service_role;

create or replace function public.org_credit_buckets(_org_id uuid) returns table (monthly integer, extra integer, monthly_ends_at timestamptz, monthly_total integer, machine_used integer, ai_used integer)
  language sql stable security definer set search_path = '' as $$
  select
    public.monthly_credits_left(_org_id),
    greatest(0, public.credit_total_net(_org_id) - public.monthly_credits_left(_org_id) - public.trial_credits_left(_org_id))::integer,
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

create or replace function public.org_trial_state(_org_id uuid) returns table (credits_left integer, ends_at timestamptz, paid boolean)
  language sql stable security definer set search_path = '' as $$
  select
    public.trial_credits_left(_org_id),
    public.trial_credits_ends_at(_org_id),
    public.credit_purchased_net(_org_id) > 0
  where auth.role() = 'service_role' or _org_id in (select public.auth_org_ids());
$$;

revoke execute on function public.org_trial_state(uuid) from public, anon;
grant execute on function public.org_trial_state(uuid) to authenticated, service_role;

create or replace function public.grant_store_trial_credits(_org_id uuid, _credits integer, _transaction_id text, _period_end timestamptz) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  _key text := 'store-trial:' || _org_id::text;
  _rows integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org_id::text, 0));

  if exists (select 1 from public.credit_ledger where org_id = _org_id and stripe_invoice_id = 'rc:' || _transaction_id) then
    return 'already_saved';
  end if;

  if exists (select 1 from public.credit_ledger where org_id = _org_id and period_key = _key) then
    return 'trial_used';
  end if;

  if _period_end <= now() then
    return 'already_saved';
  end if;

  insert into public.credit_ledger (org_id, kind, source, amount, stripe_event_id, stripe_invoice_id, expires_at, period_key)
  values (_org_id, 'grant', 'trial_credits', _credits, 'invoice:rc:' || _transaction_id, 'rc:' || _transaction_id, _period_end, _key)
  on conflict (stripe_event_id) do nothing;

  get diagnostics _rows = row_count;

  return case when _rows = 1 then 'saved' else 'already_saved' end;
end; $$;

revoke execute on function public.grant_store_trial_credits(uuid, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.grant_store_trial_credits(uuid, integer, text, timestamptz) to service_role;

commit;
