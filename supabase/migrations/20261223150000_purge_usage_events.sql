begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.purge_usage_events(cutoff timestamptz, batch_rows integer)
returns integer
language plpgsql
security definer
set search_path = public
set lock_timeout = '2s'
set statement_timeout = '30s'
as $$
declare
  removed integer;
begin
  with doomed as (
    select id from public.usage_events where created_at < cutoff order by created_at limit batch_rows
  )
  delete from public.usage_events using doomed where public.usage_events.id = doomed.id;

  get diagnostics removed = row_count;

  return removed;
end;
$$;

revoke all on function public.purge_usage_events(timestamptz, integer) from public, anon, authenticated;
grant execute on function public.purge_usage_events(timestamptz, integer) to service_role;

commit;
