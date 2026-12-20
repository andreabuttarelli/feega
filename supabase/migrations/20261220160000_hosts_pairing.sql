begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.hosts add column if not exists paired_at timestamptz;
alter table public.hosts add column if not exists remote_enabled boolean not null default false;
alter table public.hosts add column if not exists pairing_code text;

create unique index if not exists hosts_pairing_code_idx on public.hosts (pairing_code) where paired_at is null and pairing_code is not null;

update public.hosts set paired_at = created_at, remote_enabled = true where paired_at is null and pairing_code is null;

commit;
