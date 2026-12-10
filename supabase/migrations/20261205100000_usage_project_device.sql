begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.usage_events
  add column if not exists repo_name text,
  add column if not exists repo_hash text,
  add column if not exists repo_visibility text,
  add column if not exists repo_host text,
  add column if not exists repo_default_branch text,
  add column if not exists framework_version text,
  add column if not exists package_manager text,
  add column if not exists monorepo boolean,
  add column if not exists typescript boolean,
  add column if not exists size_bucket text,
  add column if not exists component_bucket text,
  add column if not exists device_id text,
  add column if not exists node_major integer,
  add column if not exists cpu_bucket text,
  add column if not exists ram_bucket text,
  add column if not exists host_version text,
  add column if not exists viewport_bucket text,
  add column if not exists browser text,
  add column if not exists browser_major integer,
  add column if not exists form_factor text;

create index if not exists usage_events_device_id_idx on public.usage_events (device_id) where device_id is not null;
create index if not exists usage_events_repo_hash_idx on public.usage_events (repo_hash) where repo_hash is not null;

commit;
