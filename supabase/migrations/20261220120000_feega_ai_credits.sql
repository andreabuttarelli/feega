begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.credit_ledger add column if not exists request_id text;

create unique index if not exists credit_ledger_request_id_key
  on public.credit_ledger (request_id)
  where request_id is not null;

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

  select coalesce(sum(case when kind = 'grant' then amount else -amount end), 0)::integer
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

create or replace function public.grant_checkout_credits(_org_id uuid, _credits integer, _checkout_id text) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare
  _rows integer;
begin
  insert into public.credit_ledger (org_id, kind, source, amount, stripe_event_id, stripe_checkout_id)
  values (_org_id, 'grant', 'one_time_purchase', _credits, 'checkout:' || _checkout_id, _checkout_id)
  on conflict (stripe_event_id) do nothing;

  get diagnostics _rows = row_count;

  return _rows = 1;
end; $$;

revoke execute on function public.grant_checkout_credits(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.grant_checkout_credits(uuid, integer, text) to service_role;

commit;
