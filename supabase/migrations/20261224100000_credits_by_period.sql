begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.credit_ledger add column if not exists period_key text;

create index if not exists credit_ledger_period_key_idx
  on public.credit_ledger (org_id, period_key)
  where period_key is not null;

drop function if exists public.grant_monthly_credits(uuid, integer, text, timestamptz);

create or replace function public.grant_monthly_credits(_org_id uuid, _credits integer, _invoice_id text, _period_end timestamptz, _period_key text default null) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare
  _rows integer;
  _held integer;
  _grant integer := _credits;
begin
  if coalesce(_invoice_id, '') = '' then
    raise exception 'grant_monthly_credits: invoice id is required';
  end if;
  if _period_end is null or _period_end <= now() then
    return false;
  end if;

  if _period_key is null then
    if _credits is null or _credits <= 0 then
      raise exception 'grant_monthly_credits: credits must be positive';
    end if;
  else
    perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org_id::text, 0));

    select coalesce(sum(amount), 0)::integer into _held
      from public.credit_ledger
      where org_id = _org_id and kind = 'grant' and source = 'monthly_credits' and period_key = _period_key;

    _grant := coalesce(_credits, 0) - _held;
    if _grant <= 0 then
      return false;
    end if;
  end if;

  insert into public.credit_ledger (org_id, kind, source, amount, stripe_event_id, stripe_invoice_id, expires_at, period_key)
  values (_org_id, 'grant', 'monthly_credits', _grant, 'invoice:' || _invoice_id, _invoice_id, _period_end, _period_key)
  on conflict (stripe_event_id) do nothing;

  get diagnostics _rows = row_count;

  return _rows = 1;
end; $$;

revoke execute on function public.grant_monthly_credits(uuid, integer, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.grant_monthly_credits(uuid, integer, text, timestamptz, text) to service_role;

commit;
