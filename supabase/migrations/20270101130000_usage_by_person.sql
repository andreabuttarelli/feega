begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.ai_request_holds
  add column if not exists project_id uuid,
  add column if not exists spent_by uuid;

create or replace function public.org_usage_by_person(
  _org_id uuid,
  _since timestamptz
) returns table (person uuid, project uuid, kind text, millicredits bigint)
  language sql stable security definer set search_path = '' as $$
  select
    coalesce(spent_by, user_id) as person,
    project_id as project,
    case when model = 'machine' then 'cloud' else 'ai' end as kind,
    coalesce(sum(millicredits), 0)::bigint as millicredits
  from public.ai_request_holds
  where org_id = _org_id
    and status = 'settled'
    and closed_at >= _since
  group by
    coalesce(spent_by, user_id),
    project_id,
    case when model = 'machine' then 'cloud' else 'ai' end;
$$;

revoke execute on function public.org_usage_by_person(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.org_usage_by_person(uuid, timestamptz) to service_role;

commit;
