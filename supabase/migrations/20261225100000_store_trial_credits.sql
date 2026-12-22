begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.grant_store_trial_credits(_org_id uuid, _credits integer, _transaction_id text, _period_end timestamptz) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  _key text := 'store-trial:' || _org_id::text;
begin
  perform pg_advisory_xact_lock(hashtextextended('credit_ledger:' || _org_id::text, 0));

  if exists (select 1 from public.credit_ledger where org_id = _org_id and stripe_invoice_id = 'rc:' || _transaction_id) then
    return 'already_saved';
  end if;

  if exists (select 1 from public.credit_ledger where org_id = _org_id and period_key = _key) then
    return 'trial_used';
  end if;

  if public.grant_monthly_credits(_org_id, _credits, 'rc:' || _transaction_id, _period_end, _key) then
    return 'saved';
  end if;

  return 'already_saved';
end; $$;

revoke execute on function public.grant_store_trial_credits(uuid, integer, text, timestamptz) from public, anon, authenticated;
grant execute on function public.grant_store_trial_credits(uuid, integer, text, timestamptz) to service_role;

commit;
