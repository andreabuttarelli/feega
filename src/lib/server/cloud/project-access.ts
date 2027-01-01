import type { SupabaseClient } from '@supabase/supabase-js';
import { can, OrgAction, type OrgRole } from '$lib/org-roles';
import { openOrg, type Signed } from '$lib/server/cli-auth';
import { asBearer } from '$lib/server/projects/handlers';
import { isProjectId } from '$lib/server/projects/validate';
import { Http, orgRoleOf, reject } from './access';

export type TeamProject = { id: string; orgId: string; name: string; repo: string | null; branch: string | null; personalOf?: string | null };

export type OpenedProject = { supabase: SupabaseClient; user: Signed; project: TeamProject; canEdit: boolean; role: OrgRole };

type Row = { id: string; org_id: string; name: string; repo: string | null; branch: string | null; personal_of?: string | null };

const isHidden = (row: Row, userId: string): boolean => Boolean(row.personal_of) && row.personal_of !== userId;

export async function openProject(sessionToken: string, id: unknown, action: OrgAction): Promise<OpenedProject | Response> {
  if (typeof id !== 'string' || !isProjectId(id)) {
    return reject('invalid_project', Http.BadRequest);
  }

  const opened = await openOrg(asBearer(sessionToken, {}));
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user } = opened.call;
  const { data } = await supabase.from('team_projects').select('*').eq('id', id).maybeSingle();
  const row = data as Row | null;
  if (!row || isHidden(row, user.id)) {
    return reject('project_not_found', Http.NotFound);
  }

  const role = await orgRoleOf(supabase, row.org_id, user.id);
  if (!role || !can(role, action)) {
    return reject('view_only', Http.Forbidden);
  }

  return { supabase, user, role, canEdit: can(role, OrgAction.Edit), project: { id: row.id, orgId: row.org_id, name: row.name, repo: row.repo, branch: row.branch, personalOf: row.personal_of ?? null } };
}
