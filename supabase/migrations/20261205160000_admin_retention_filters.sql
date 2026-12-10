begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.admin_retention_v2(
  p_from date,
  p_to date,
  p_today date,
  p_unit text,
  p_population text,
  p_entry text,
  p_return text,
  p_exclude_ci boolean
)
returns jsonb
language sql stable
set search_path = public, pg_temp
as $$
  with valid as (
    select coalesce(p_unit in ('installs', 'devices')
      and p_population in ('all', 'signed_in', 'anonymous')
      and p_entry in ('any', 'project', 'element', 'edit')
      and p_return in ('any', 'opened', 'edit')
      and p_exclude_ci is not null, false) as ok
  ),
  events as (
    select
      case when p_unit = 'devices' then e.device_id else e.install_id::text end as unit,
      e.event,
      coalesce(e.signed_in, false) as signed_in,
      (e.created_at at time zone 'utc')::date as day
    from public.usage_events e, valid
    where valid.ok
      and e.ext_version ~ '^\d+\.\d+\.\d+'
      and e.created_at >= ((p_from - 30)::timestamp at time zone 'utc')
      and (not p_exclude_ci or e.ci is distinct from true)
      and (p_unit = 'installs' or e.device_id is not null)
  ),
  units as (
    select unit, bool_or(signed_in) as signed_in from events group by unit
  ),
  entries as (
    select unit, min(day) as first_day
    from events
    where p_entry = 'any'
      or event = any(case p_entry
        when 'project' then array['project_detected']
        when 'element' then array['element_selected']
        else array['first_edit', 'edit']
      end)
    group by unit
  ),
  cohort as (
    select entries.unit, entries.first_day, date_trunc('week', entries.first_day)::date as week
    from entries
    join units using (unit)
    where entries.first_day between p_from and p_to
      and (p_population = 'all'
        or (p_population = 'signed_in' and units.signed_in)
        or (p_population = 'anonymous' and not units.signed_in))
  ),
  returns as (
    select distinct unit, day
    from events
    where p_return = 'any'
      or event = any(case p_return
        when 'opened' then array['opened', 'editor_opened']
        else array['first_edit', 'edit']
      end)
  ),
  retained as (
    select (r.day - c.first_day) as off, count(*) as installs
    from cohort c
    join returns r using (unit)
    where r.day - c.first_day between 1 and 30 and r.day <= p_today
    group by 1
  ),
  week_active as (
    select c.week, ((r.day - c.week) / 7) as off, count(distinct c.unit) as installs
    from cohort c
    join returns r using (unit)
    where (r.day - c.week) / 7 between 1 and 4
    group by 1, 2
  )
  select jsonb_build_object(
    'firsts', coalesce((select jsonb_agg(jsonb_build_object('day', first_day, 'installs', n) order by first_day) from (select first_day, count(*) as n from cohort group by 1) f), '[]'::jsonb),
    'retained', coalesce((select jsonb_agg(jsonb_build_object('offset', off, 'installs', installs) order by off) from retained), '[]'::jsonb),
    'weekActive', coalesce((select jsonb_agg(jsonb_build_object('week', week, 'offset', off, 'installs', installs) order by week, off) from week_active), '[]'::jsonb)
  )
$$;

revoke all on function public.admin_retention_v2(date, date, date, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_retention_v2(date, date, date, text, text, text, text, boolean) to service_role;

commit;
