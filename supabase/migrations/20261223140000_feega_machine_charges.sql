begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.cloud_sandboxes add column if not exists charged_minutes integer not null default 0 check (charged_minutes >= 0);

alter table public.cloud_sandboxes add column if not exists credits_out_at timestamptz;

commit;
