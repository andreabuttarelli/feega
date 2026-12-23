begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.team_projects
  add column if not exists carry_ready_at timestamptz;

commit;
