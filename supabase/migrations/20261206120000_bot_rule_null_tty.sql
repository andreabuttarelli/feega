begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create or replace function public.admin_excluded_installs(p_exclude boolean)
returns table(install_id uuid)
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
  having bool_and(e.os = 'linux' and e.tty is not true and e.editor = 'npx')
    and not bool_or(e.event = 'project_detected')
$$;

commit;
