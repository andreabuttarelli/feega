begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create index if not exists usage_events_install_created_idx on public.usage_events (install_id, created_at);

create or replace function public.admin_active_now(p_now timestamptz)
returns jsonb
language sql stable
set search_path = public, pg_temp
as $$
  with recent as (
    select install_id, created_at
    from public.usage_events
    where ext_version ~ '^\d+\.\d+\.\d+'
      and created_at >= p_now - interval '30 minutes'
      and created_at <= p_now
  ),
  minutes as (
    select floor(extract(epoch from (p_now - created_at)) / 60)::int as ago, count(distinct install_id) as installs
    from recent
    group by 1
  )
  select jsonb_build_object(
    'count', (select count(distinct install_id) from recent where created_at >= p_now - interval '5 minutes'),
    'minutes', coalesce((select jsonb_agg(jsonb_build_object('ago', ago, 'installs', installs) order by ago) from minutes), '[]'::jsonb)
  )
$$;

create or replace function public.admin_countries(p_from date, p_to date)
returns table (country text, installs bigint)
language sql stable
set search_path = public, pg_temp
as $$
  with events as (
    select install_id, country, created_at, (created_at at time zone 'utc')::date as day
    from public.usage_events
    where ext_version ~ '^\d+\.\d+\.\d+'
      and created_at >= (p_from::timestamp at time zone 'utc')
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

create or replace function public.admin_retention(p_from date, p_to date, p_today date)
returns jsonb
language sql stable
set search_path = public, pg_temp
as $$
  with events as (
    select distinct install_id, (created_at at time zone 'utc')::date as day
    from public.usage_events
    where ext_version ~ '^\d+\.\d+\.\d+'
      and created_at >= ((p_from - 30)::timestamp at time zone 'utc')
  ),
  firsts as (
    select install_id, min(day) as first_day from events group by install_id
  ),
  cohort as (
    select install_id, first_day, date_trunc('week', first_day)::date as week
    from firsts
    where first_day between p_from and p_to
  ),
  retained as (
    select (e.day - c.first_day) as off, count(*) as installs
    from cohort c
    join events e using (install_id)
    where e.day - c.first_day between 1 and 30 and e.day <= p_today
    group by 1
  ),
  week_active as (
    select c.week, ((e.day - c.week) / 7) as off, count(distinct c.install_id) as installs
    from cohort c
    join events e using (install_id)
    where (e.day - c.week) / 7 between 1 and 4
    group by 1, 2
  )
  select jsonb_build_object(
    'firsts', coalesce((select jsonb_agg(jsonb_build_object('day', first_day, 'installs', n) order by first_day) from (select first_day, count(*) as n from cohort group by 1) f), '[]'::jsonb),
    'retained', coalesce((select jsonb_agg(jsonb_build_object('offset', off, 'installs', installs) order by off) from retained), '[]'::jsonb),
    'weekActive', coalesce((select jsonb_agg(jsonb_build_object('week', week, 'offset', off, 'installs', installs) order by week, off) from week_active), '[]'::jsonb)
  )
$$;

create or replace function public.admin_growth_first_days(p_metric text)
returns table (day date, installs bigint)
language plpgsql stable
set search_path = public, pg_temp
as $$
begin
  if p_metric = 'installs' then
    return query select f.first_day, count(*) from (select min((created_at at time zone 'utc')::date) as first_day from public.usage_events where ext_version ~ '^\d+\.\d+\.\d+' group by install_id) f group by 1;
  elsif p_metric = 'devices' then
    return query select f.first_day, count(*) from (select min((created_at at time zone 'utc')::date) as first_day from public.usage_events where ext_version ~ '^\d+\.\d+\.\d+' and device_id is not null group by device_id) f group by 1;
  elsif p_metric = 'firstEdits' then
    return query select f.first_day, count(*) from (select min((created_at at time zone 'utc')::date) as first_day from public.usage_events where ext_version ~ '^\d+\.\d+\.\d+' and event = 'first_edit' group by install_id) f group by 1;
  elsif p_metric = 'signIns' then
    return query select f.first_day, count(*) from (select min((created_at at time zone 'utc')::date) as first_day from public.usage_events where ext_version ~ '^\d+\.\d+\.\d+' and event = 'sign_in' group by install_id) f group by 1;
  elsif p_metric = 'users' then
    return query select f.first_day, count(*) from (select min((created_at at time zone 'utc')::date) as first_day from public.profiles group by id) f group by 1;
  elsif p_metric = 'teams' then
    return query select f.first_day, count(*) from (select min((created_at at time zone 'utc')::date) as first_day from public.orgs group by id) f group by 1;
  elsif p_metric = 'relayShares' then
    return query select f.first_day, count(*) from (select min((started_at at time zone 'utc')::date) as first_day from public.share_sessions group by host_user_id) f group by 1;
  elsif p_metric = 'collaborations' then
    return query select f.first_day, count(*) from (select min((joined_at at time zone 'utc')::date) as first_day from public.share_members group by session_id) f group by 1;
  elsif p_metric = 'cloudProjects' then
    return query select f.first_day, count(*) from (select min((created_at at time zone 'utc')::date) as first_day from public.cloud_projects group by org_id) f group by 1;
  elsif p_metric = 'githubConnections' then
    return query select f.first_day, count(*) from (select min((connected_at at time zone 'utc')::date) as first_day from public.github_connections group by user_id) f group by 1;
  end if;
exception
  when undefined_column or undefined_table then
    return;
end
$$;

create or replace function public.admin_projects_summary()
returns jsonb
language sql stable
set search_path = public, pg_temp
as $$
  with events as (
    select install_id, device_id, event, created_at, editor, os, framework, framework_version, package_manager, monorepo, typescript,
      size_bucket, repo_name, repo_hash, repo_visibility, repo_host, browser, form_factor, viewport_bucket, node_major, cpu_bucket, ram_bucket, host_version
    from public.usage_events
    where event in ('project_detected', 'opened')
      and ext_version ~ '^\d+\.\d+\.\d+'
      and (ci is null or ci = false)
  ),
  dims as (
    select e.install_id, e.created_at, d.dim, d.value
    from events e
    cross join lateral (values
      ('frameworks', e.framework),
      ('frameworkVersions', case when e.framework is not null and e.framework_version is not null then e.framework || ' ' || e.framework_version end),
      ('packageManagers', e.package_manager),
      ('visibility', e.repo_visibility),
      ('hosts', e.repo_host),
      ('sizes', e.size_bucket),
      ('monorepo', case e.monorepo when true then 'yes' when false then 'no' end),
      ('typescript', case e.typescript when true then 'yes' when false then 'no' end),
      ('os', e.os),
      ('editors', e.editor),
      ('browsers', e.browser),
      ('formFactors', e.form_factor),
      ('viewports', e.viewport_bucket),
      ('nodeMajors', e.node_major::text),
      ('cpus', e.cpu_bucket),
      ('rams', e.ram_bucket),
      ('hostVersions', e.host_version)
    ) as d(dim, value)
    where d.value is not null
  ),
  latest as (
    select distinct on (dim, install_id) dim, install_id, value
    from dims
    order by dim, install_id, created_at desc
  ),
  counts as (
    select dim, value, count(*) as installs from latest group by dim, value
  ),
  projects as (
    select install_id, count(distinct coalesce(repo_hash, repo_name)) as n
    from events
    where coalesce(repo_hash, repo_name) is not null
    group by install_id
  ),
  repos as (
    select repo_name as name, min(created_at at time zone 'utc')::date as first, max(created_at at time zone 'utc')::date as last, count(distinct install_id) as installs
    from events
    where repo_visibility = 'public' and repo_name is not null and repo_name <> ''
    group by repo_name
    order by last desc, name asc
    limit 100
  )
  select jsonb_build_object(
    'empty', not exists (select 1 from events where event = 'project_detected'),
    'installs', (select count(distinct install_id) from events),
    'devices', (select count(distinct device_id) from events where device_id is not null and device_id <> ''),
    'counts', coalesce((select jsonb_agg(jsonb_build_object('dim', dim, 'value', value, 'installs', installs)) from counts), '[]'::jsonb),
    'perInstall', coalesce((select jsonb_agg(jsonb_build_object('projects', n, 'installs', c)) from (select n, count(*) as c from projects group by n) p), '[]'::jsonb),
    'publicRepos', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'first', first, 'last', last, 'installs', installs) order by last desc, name asc) from repos), '[]'::jsonb)
  )
$$;

revoke all on function public.admin_active_now(timestamptz) from public, anon, authenticated;
revoke all on function public.admin_countries(date, date) from public, anon, authenticated;
revoke all on function public.admin_retention(date, date, date) from public, anon, authenticated;
revoke all on function public.admin_growth_first_days(text) from public, anon, authenticated;
revoke all on function public.admin_projects_summary() from public, anon, authenticated;

grant execute on function public.admin_active_now(timestamptz) to service_role;
grant execute on function public.admin_countries(date, date) to service_role;
grant execute on function public.admin_retention(date, date, date) to service_role;
grant execute on function public.admin_growth_first_days(text) to service_role;
grant execute on function public.admin_projects_summary() to service_role;

commit;
