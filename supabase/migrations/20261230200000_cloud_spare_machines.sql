begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_spare_machines (
  name text primary key,
  template text not null,
  region text not null,
  created_at timestamptz not null default now()
);

alter table public.cloud_spare_machines enable row level security;

revoke all on table public.cloud_spare_machines from anon, authenticated;

commit;
