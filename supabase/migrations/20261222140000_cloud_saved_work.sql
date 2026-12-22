begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

create table if not exists public.cloud_saved_work (
  project_id uuid primary key references public.team_projects (id) on delete cascade,
  org_id uuid not null references public.orgs (id) on delete cascade,
  base_sha text not null check (base_sha ~ '^[0-9a-f]{6,64}$'),
  autosave_ref text not null,
  last_sha text,
  visible_branch text check (visible_branch like 'feega/%'),
  visible_sha text,
  pull_url text,
  saved_at timestamptz,
  state jsonb not null default '{}'::jsonb,
  held jsonb not null default '[]'::jsonb,
  last_error text,
  archive_path text,
  archive_expires_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.cloud_saved_work enable row level security;

create policy cloud_saved_work_read on public.cloud_saved_work for select
  using (org_id in (select public.auth_org_ids()));

insert into storage.buckets (id, name, public)
values ('cloud-work-archives', 'cloud-work-archives', false)
on conflict (id) do nothing;

commit;
