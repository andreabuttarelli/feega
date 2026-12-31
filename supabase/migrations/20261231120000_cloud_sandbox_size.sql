begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.cloud_sandboxes
  add column if not exists size text not null default '2vcpu-4gb'
  check (size in ('2vcpu-4gb', '4vcpu-8gb', '4vcpu-16gb'));

commit;
