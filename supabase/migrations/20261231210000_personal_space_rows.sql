begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

drop policy if exists cloud_sandbox_sessions_personal on public.cloud_sandbox_sessions;
create policy cloud_sandbox_sessions_personal on public.cloud_sandbox_sessions as restrictive for select
  using (exists (select 1 from public.team_projects parent where parent.id = cloud_sandbox_sessions.project_id));

drop policy if exists cloud_saved_work_personal on public.cloud_saved_work;
create policy cloud_saved_work_personal on public.cloud_saved_work as restrictive for select
  using (exists (select 1 from public.team_projects parent where parent.id = cloud_saved_work.project_id));

drop policy if exists cloud_project_env_personal on public.cloud_project_env;
create policy cloud_project_env_personal on public.cloud_project_env as restrictive for select
  using (exists (select 1 from public.team_projects parent where parent.id = cloud_project_env.project_id));

drop policy if exists agent_actions_personal on public.agent_actions;
create policy agent_actions_personal on public.agent_actions as restrictive for select
  using (exists (select 1 from public.team_projects parent where parent.id = agent_actions.project_id));

drop policy if exists project_presence_personal on public.project_presence;
create policy project_presence_personal on public.project_presence as restrictive for select
  using (exists (select 1 from public.team_projects parent where parent.id = project_presence.project_id));

drop policy if exists share_members_personal on public.share_members;
create policy share_members_personal on public.share_members as restrictive for select
  using (exists (select 1 from public.share_sessions parent where parent.id = share_members.session_id));

drop policy if exists share_comments_personal on public.share_comments;
create policy share_comments_personal on public.share_comments as restrictive for select
  using (exists (select 1 from public.share_sessions parent where parent.id = share_comments.session_id));

drop policy if exists share_revisions_personal on public.share_revisions;
create policy share_revisions_personal on public.share_revisions as restrictive for select
  using (exists (select 1 from public.share_sessions parent where parent.id = share_revisions.session_id));

drop policy if exists share_verdicts_personal on public.share_verdicts;
create policy share_verdicts_personal on public.share_verdicts as restrictive for select
  using (exists (select 1 from public.share_sessions parent where parent.id = share_verdicts.session_id));

commit;
