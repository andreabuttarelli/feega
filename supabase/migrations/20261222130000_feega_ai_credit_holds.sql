begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.credit_ledger add column if not exists request_id text;

create unique index if not exists credit_ledger_request_id_key
  on public.credit_ledger (request_id)
  where request_id is not null;

create table if not exists public.ai_request_holds (
  request_id text primary key,
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid,
  model text not null,
  reserved integer not null check (reserved > 0),
  status text not null default 'open' check (status in ('open', 'settled', 'released')),
  forwarded_at timestamptz,
  millicredits integer,
  progress_millicredits integer not null default 0 check (progress_millicredits >= 0),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists ai_request_holds_org_open_idx on public.ai_request_holds (org_id) where status = 'open';
create index if not exists ai_request_holds_org_created_idx on public.ai_request_holds (org_id, created_at desc);
create index if not exists ai_request_holds_user_created_idx on public.ai_request_holds (user_id, created_at desc);
create index if not exists ai_request_holds_stale_idx on public.ai_request_holds (created_at) where status = 'open';

alter table public.ai_request_holds enable row level security;

revoke all on table public.ai_request_holds from public, anon, authenticated;

create table if not exists public.ai_usage_carry (
  org_id uuid primary key references public.orgs(id) on delete cascade,
  millicredits integer not null default 0 check (millicredits >= 0 and millicredits < 1000)
);

alter table public.ai_usage_carry enable row level security;

revoke all on table public.ai_usage_carry from public, anon, authenticated;

create or replace function public.ai_spendable(_org_id uuid) returns integer
  language sql stable security definer set search_path = '' as $$
  select greatest(0, least(
    (select coalesce(sum(case when kind = 'grant' then amount else -amount end), 0)
       from public.credit_ledger
       where org_id = _org_id and (kind = 'debit' or expires_at is null or expires_at > now())),
    (select coalesce(sum(amount) filter (where kind = 'grant' and source in ('one_time_purchase', 'subscription_renewal')), 0)
          - coalesce(sum(amount) filter (where kind = 'debit' and source in ('ai_usage', 'refund')), 0)
       from public.credit_ledger
       where org_id = _org_id)
  ))::integer;
$$;

revoke execute on function public.ai_spendable(uuid) from public, anon, authenticated;
grant execute on function public.ai_spendable(uuid) to service_role;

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

  if public.ai_spendable(_org_id) - _held < _reserve then
    return query select 'insufficient'::text, 0;
    return;
  end if;

  insert into public.ai_request_holds (request_id, org_id, user_id, model, reserved)
  values (_request_id, _org_id, _user_id, _model, _reserve);

  return query select 'ok'::text, _reserve;
end; $$;

revoke execute on function public.reserve_ai_credits(uuid, uuid, text, text, integer, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_credits(uuid, uuid, text, text, integer, integer, integer, integer, integer) to service_role;

create or replace function public.mark_ai_forwarded(_request_id text) returns boolean
  language sql security definer set search_path = '' as $$
  with marked as (
    update public.ai_request_holds set forwarded_at = now()
      where request_id = _request_id and status = 'open' and forwarded_at is null
      returning 1
  )
  select exists (select 1 from marked);
$$;

revoke execute on function public.mark_ai_forwarded(text) from public, anon, authenticated;
grant execute on function public.mark_ai_forwarded(text) to service_role;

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

  if _taken > 0 then
    insert into public.credit_ledger (org_id, kind, source, amount, request_id, note)
    values (_org, 'debit', 'ai_usage', _taken, _request_id, 'Feega ' || _model);
  end if;

  update public.ai_usage_carry set millicredits = _total % 1000 where org_id = _org;
  update public.ai_request_holds set status = 'settled', millicredits = _millicredits, closed_at = now() where request_id = _request_id;

  return _taken;
end; $$;

revoke execute on function public.settle_ai_credits(text, integer) from public, anon, authenticated;
grant execute on function public.settle_ai_credits(text, integer) to service_role;

create or replace function public.release_ai_credits(_request_id text) returns boolean
  language sql security definer set search_path = '' as $$
  with released as (
    update public.ai_request_holds set status = 'released', closed_at = now()
      where request_id = _request_id and status = 'open'
      returning 1
  )
  select exists (select 1 from released);
$$;

revoke execute on function public.release_ai_credits(text) from public, anon, authenticated;
grant execute on function public.release_ai_credits(text) to service_role;

create or replace function public.record_ai_progress(_request_id text, _millicredits integer) returns void
  language sql security definer set search_path = '' as $$
  update public.ai_request_holds
    set progress_millicredits = greatest(progress_millicredits, least(_millicredits, reserved * 1000))
    where request_id = _request_id and status = 'open' and forwarded_at is not null;
$$;

revoke execute on function public.record_ai_progress(text, integer) from public, anon, authenticated;
grant execute on function public.record_ai_progress(text, integer) to service_role;

create or replace function public.close_stale_ai_holds(_older_than interval) returns table (settled integer, released integer, unbilled_millicredits integer)
  language plpgsql security definer set search_path = '' as $$
declare
  _hold record;
  _settled integer := 0;
  _released integer := 0;
  _unbilled integer := 0;
begin
  for _hold in
    select request_id, reserved, forwarded_at, progress_millicredits
      from public.ai_request_holds
      where status = 'open' and created_at < now() - _older_than
      order by created_at
      limit 500
  loop
    if _hold.forwarded_at is null then
      perform public.release_ai_credits(_hold.request_id);
      _released := _released + 1;
    else
      perform public.settle_ai_credits(_hold.request_id, _hold.progress_millicredits);
      _settled := _settled + 1;
      _unbilled := _unbilled + (_hold.reserved * 1000 - _hold.progress_millicredits);
    end if;
  end loop;

  return query select _settled, _released, _unbilled;
end; $$;

revoke execute on function public.close_stale_ai_holds(interval) from public, anon, authenticated;
grant execute on function public.close_stale_ai_holds(interval) to service_role;

commit;
