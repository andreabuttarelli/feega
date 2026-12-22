begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.app_trigger_attempts (
  org_id uuid not null references public.orgs (id) on delete cascade,
  toolkit text not null,
  slug text not null,
  config_key text not null,
  created_at timestamptz not null default now(),
  primary key (org_id, toolkit, slug, config_key)
);

alter table public.app_trigger_attempts enable row level security;

create policy app_trigger_attempts_read on public.app_trigger_attempts for select
  using (org_id in (select public.auth_org_ids()));

commit;
