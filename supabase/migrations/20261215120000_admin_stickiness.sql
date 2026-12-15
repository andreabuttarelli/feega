create or replace function public.admin_stickiness(p_now timestamptz, p_exclude_internal boolean)
returns table (population text, dau numeric, wau bigint, mau bigint)
language sql stable
set search_path = public, pg_temp
as $$
  with internal_installs as (
    select x.install_id from public.admin_excluded_installs(p_exclude_internal) x
  ),
  events as (
    select install_id, event, (created_at at time zone 'utc')::date as day
    from public.usage_events e
    where ext_version ~ '^\d+\.\d+\.\d+'
      and created_at >= p_now - interval '30 days'
      and created_at < p_now
      and not exists (select 1 from internal_installs i where i.install_id = e.install_id)
  ),
  tagged as (
    select install_id, day, 'any' as population from events
    union all
    select install_id, day, 'edit' from events where event = 'edit'
  ),
  today as (
    select (p_now at time zone 'utc')::date as d
  ),
  daily as (
    select t.population, t.day, count(distinct t.install_id) as n
    from tagged t, today
    where t.day >= today.d - 7 and t.day < today.d
    group by 1, 2
  )
  select p.population,
    coalesce((select round(sum(n)::numeric / 7, 1) from daily d where d.population = p.population), 0),
    (select count(distinct install_id) from tagged t, today where t.population = p.population and t.day >= today.d - 7),
    (select count(distinct install_id) from tagged t where t.population = p.population)
  from (values ('any'), ('edit')) as p(population)
$$;

revoke all on function public.admin_stickiness(timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.admin_stickiness(timestamptz, boolean) to service_role;
