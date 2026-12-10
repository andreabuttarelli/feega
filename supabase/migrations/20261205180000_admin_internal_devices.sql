begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.admin_internal_devices (
  device_id text primary key check (device_id ~ '^[0-9a-f]{32}$'),
  label text not null check (length(label) between 1 and 60),
  added_at timestamptz not null default now()
);

alter table public.admin_internal_devices enable row level security;

revoke all on public.admin_internal_devices from public, anon, authenticated;
grant select, insert, update, delete on public.admin_internal_devices to service_role;

create or replace function public.admin_internal_devices_overview()
returns table (device_id text, label text, added_at timestamptz, events bigint)
language sql stable
set search_path = public, pg_temp
as $$
  select d.device_id, d.label, d.added_at, count(e.id)
  from public.admin_internal_devices d
  left join public.usage_events e on e.device_id = d.device_id
  group by d.device_id, d.label, d.added_at
  order by d.added_at, d.device_id
$$;

create or replace function public.admin_excluded_installs(p_exclude boolean)
returns table (install_id uuid)
language sql stable
set search_path = public, pg_temp
as $$
  select e.install_id
  from public.usage_events e
  join public.admin_internal_devices d on d.device_id = e.device_id
  where coalesce(p_exclude, false)
  union
  select e.install_id
  from public.usage_events e
  where coalesce(p_exclude, false)
    and e.ext_version ~ '^\d+\.\d+\.\d+'
  group by e.install_id
  having bool_and(e.os = 'linux' and e.tty is false and e.editor = 'npx')
    and not bool_or(e.event = 'project_detected')
$$;

create or replace function public.admin_retention_v3(
  p_from date,
  p_to date,
  p_today date,
  p_unit text,
  p_population text,
  p_entry text,
  p_return text,
  p_exclude_ci boolean,
  p_exclude_internal boolean,
  p_granularity text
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
      and p_granularity in ('day', 'week')
      and p_exclude_ci is not null
      and p_exclude_internal is not null, false) as ok
  ),
  since as (
    select case when p_granularity = 'week' then '-infinity'::timestamptz else ((p_from - 30)::timestamp at time zone 'utc') end as at
    from valid
    where ok
  ),
  internal_installs as (
    select x.install_id from public.admin_excluded_installs(p_exclude_internal) x, valid where valid.ok
  ),
  events as (
    select
      case when p_unit = 'devices' then e.device_id else e.install_id::text end as unit,
      e.event,
      coalesce(e.signed_in, false) as signed_in,
      (e.created_at at time zone 'utc')::date as day
    from public.usage_events e, valid, since
    where valid.ok
      and e.ext_version ~ '^\d+\.\d+\.\d+'
      and e.created_at >= since.at
      and (not p_exclude_ci or e.ci is distinct from true)
      and (p_unit = 'installs' or e.device_id is not null)
      and not exists (select 1 from internal_installs i where i.install_id = e.install_id)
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
    where p_granularity = 'day' and r.day - c.first_day between 1 and 30 and r.day <= p_today
    group by 1
  ),
  week_active as (
    select c.week, ((r.day - c.week) / 7) as off, count(distinct c.unit) as installs
    from cohort c
    join returns r using (unit)
    where ((r.day - c.week) / 7) = any(case p_granularity when 'week' then array[1, 2, 3, 4, 8, 12] else array[1, 2, 3, 4] end)
    group by 1, 2
  )
  select jsonb_build_object(
    'firsts', coalesce((select jsonb_agg(jsonb_build_object('day', first_day, 'installs', n) order by first_day) from (select first_day, count(*) as n from cohort group by 1) f), '[]'::jsonb),
    'retained', coalesce((select jsonb_agg(jsonb_build_object('offset', off, 'installs', installs) order by off) from retained), '[]'::jsonb),
    'weekActive', coalesce((select jsonb_agg(jsonb_build_object('week', week, 'offset', off, 'installs', installs) order by week, off) from week_active), '[]'::jsonb)
  )
$$;

create or replace function public.admin_countries_v2(p_from date, p_to date, p_exclude_internal boolean)
returns table (country text, installs bigint)
language sql stable
set search_path = public, pg_temp
as $$
  with internal_installs as (
    select x.install_id from public.admin_excluded_installs(p_exclude_internal) x
  ),
  events as (
    select install_id, country, created_at, (created_at at time zone 'utc')::date as day
    from public.usage_events e
    where ext_version ~ '^\d+\.\d+\.\d+'
      and created_at >= (p_from::timestamp at time zone 'utc')
      and not exists (select 1 from internal_installs i where i.install_id = e.install_id)
  ),
  seen as (
    select install_id from events where day between p_from and p_to group by install_id
  ),
  latest as (
    select distinct on (install_id) install_id, country
    from events
    where install_id in (select install_id from seen)
    order by install_id, created_at desc
  )
  select latest.country, count(*) from latest group by latest.country
$$;

create or replace function public.admin_growth_first_days_v2(p_metric text, p_exclude_internal boolean)
returns table (day date, installs bigint)
language sql stable
set search_path = public, pg_temp
as $$
  with internal_installs as (
    select x.install_id from public.admin_excluded_installs(p_exclude_internal) x
  ),
  picked as (
    select
      case p_metric when 'devices' then e.device_id else e.install_id::text end as key,
      (e.created_at at time zone 'utc')::date as day
    from public.usage_events e
    where p_metric in ('installs', 'devices', 'firstEdits', 'signIns')
      and e.ext_version ~ '^\d+\.\d+\.\d+'
      and case p_metric
        when 'devices' then e.device_id is not null
        when 'firstEdits' then e.event = 'first_edit'
        when 'signIns' then e.event = 'sign_in'
        else true
      end
      and not exists (select 1 from internal_installs i where i.install_id = e.install_id)
  )
  select f.first_day, count(*) from (select min(day) as first_day from picked group by key) f group by 1
$$;

revoke all on function public.admin_excluded_installs(boolean) from public, anon, authenticated;
revoke all on function public.admin_internal_devices_overview() from public, anon, authenticated;
revoke all on function public.admin_retention_v3(date, date, date, text, text, text, text, boolean, boolean, text) from public, anon, authenticated;
revoke all on function public.admin_countries_v2(date, date, boolean) from public, anon, authenticated;
revoke all on function public.admin_growth_first_days_v2(text, boolean) from public, anon, authenticated;

grant execute on function public.admin_excluded_installs(boolean) to service_role;
grant execute on function public.admin_internal_devices_overview() to service_role;
grant execute on function public.admin_retention_v3(date, date, date, text, text, text, text, boolean, boolean, text) to service_role;
grant execute on function public.admin_countries_v2(date, date, boolean) to service_role;
grant execute on function public.admin_growth_first_days_v2(text, boolean) to service_role;

commit;
