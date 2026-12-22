begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.hosts
  add column if not exists project_id uuid references public.projects (id) on delete set null;

create index if not exists hosts_project_idx on public.hosts (project_id);

commit;
