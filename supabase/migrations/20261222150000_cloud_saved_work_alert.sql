begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.cloud_saved_work add column if not exists alerted_at timestamptz;

commit;
