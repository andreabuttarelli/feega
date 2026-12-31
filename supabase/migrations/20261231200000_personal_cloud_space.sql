begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

alter table public.team_projects
  add column if not exists personal_of uuid references auth.users (id) on delete cascade;

alter table public.team_projects drop constraint if exists team_projects_personal_check;
alter table public.team_projects
  add constraint team_projects_personal_check check (personal_of is null or (personal_of = created_by and repo is null));

create unique index if not exists team_projects_personal_key
  on public.team_projects (org_id, personal_of) where personal_of is not null;
create index if not exists team_projects_personal_of_idx
  on public.team_projects (personal_of) where personal_of is not null;

alter table public.share_sessions drop constraint if exists share_sessions_visibility_check;
alter table public.share_sessions
  add constraint share_sessions_visibility_check check (visibility in ('link', 'org', 'own'));

drop policy if exists team_projects_personal on public.team_projects;
create policy team_projects_personal on public.team_projects as restrictive for all
  using (personal_of is null or personal_of = (select auth.uid()))
  with check (personal_of is null or personal_of = (select auth.uid()));

drop policy if exists share_sessions_personal on public.share_sessions;
create policy share_sessions_personal on public.share_sessions as restrictive for select
  using (visibility <> 'own' or host_user_id = (select auth.uid()));

drop policy if exists cloud_sandboxes_personal on public.cloud_sandboxes;
create policy cloud_sandboxes_personal on public.cloud_sandboxes as restrictive for select
  using (exists (select 1 from public.team_projects p where p.id = cloud_sandboxes.project_id));

commit;
