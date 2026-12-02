begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.usage_events
  add column if not exists ci boolean,
  add column if not exists tty boolean,
  add column if not exists container boolean,
  add column if not exists launched_by text;

create or replace function public.admin_usage_funnel_steps()
returns table (step text, installs bigint)
language sql stable
as $$
  with e as (
    select install_id, event, signed_in, created_at
    from public.usage_events
    where ext_version ~ '^\d+\.\d+\.\d+'
      and ci is not true
  ),
  cohort as (
    select install_id, min(created_at) as first_at
    from e
    group by install_id
    having min(created_at) >= now() - interval '30 days'
  ),
  reached as (
    select 1 as ord, 'first_seen' as step, c.install_id from cohort c
    union all
    select 2, 'project_detected', c.install_id from cohort c join e using (install_id) where e.event in ('project_detected', 'preview_ready')
    union all
    select 3, 'first_edit', c.install_id from cohort c join e using (install_id) where e.event in ('first_edit', 'edit')
    union all
    select 4, 'signed_in', c.install_id from cohort c join e using (install_id) where e.event = 'sign_in' or e.signed_in is true
    union all
    select 5, 'returned_7d', c.install_id from cohort c join e using (install_id) where e.created_at >= c.first_at + interval '7 days'
  )
  select step, count(distinct install_id) from reached group by ord, step order by ord
$$;

commit;
