begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.hosts add column if not exists projects jsonb not null default '[]'::jsonb;

commit;
