begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.grant_store_credits(_org_id uuid, _credits integer, _transaction_id text, _period_end timestamptz, _purchased_at timestamptz) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare
  _held_key text;
  _held_ends timestamptz;
  _key text;
begin
  perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org_id::text, 0));

  select period_key, expires_at into _held_key, _held_ends
    from public.credit_ledger
    where org_id = _org_id and kind = 'grant' and source = 'monthly_credits'
      and period_key like 'store:%' and expires_at > now()
    order by expires_at desc
    limit 1;

  if _held_key is not null and _purchased_at < _held_ends - interval '1 day' then
    _key := _held_key;
  else
    _key := 'store:' || _org_id::text || ':' || extract(epoch from _period_end)::bigint::text;
  end if;

  return public.grant_monthly_credits(_org_id, _credits, 'rc:' || _transaction_id, _period_end, _key);
end; $$;

revoke execute on function public.grant_store_credits(uuid, integer, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.grant_store_credits(uuid, integer, text, timestamptz, timestamptz) to service_role;

commit;
