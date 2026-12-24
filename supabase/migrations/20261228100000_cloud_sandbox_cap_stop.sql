begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.cloud_sandboxes add column if not exists cap_stop_at timestamptz;

commit;
