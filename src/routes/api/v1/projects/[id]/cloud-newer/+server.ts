import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { can, OrgAction } from '$lib/org-roles';
import { sandboxPathOf } from '$lib/projects/paths';
import { openOrg } from '$lib/server/cli-auth';
import { Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { readCloudNewer } from '$lib/server/projects/cloud-newer';
import { isHidden } from '$lib/server/projects/hidden';
import { isProjectId } from '$lib/server/projects/validate';

type ProjectRow = { id: string; org_id: string; personal_of?: string | null };

export const GET: RequestHandler = async ({ request, params }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const projectId = params.id;
  if (!isProjectId(projectId)) {
    return reject('project_not_found', Http.NotFound);
  }

  const { supabase, user, apiKey } = opened.call;
  const { data } = await supabase.from('team_projects').select('id, org_id, personal_of').eq('id', projectId).maybeSingle();
  const row = data as ProjectRow | null;
  if (!row || isHidden(row, user.id) || (apiKey && apiKey.org_id !== row.org_id)) {
    return reject('project_not_found', Http.NotFound);
  }

  const role = await orgRoleOf(supabase, row.org_id, user.id);
  if (!role) {
    return reject('project_not_found', Http.NotFound);
  }
  if (!can(role, OrgAction.View)) {
    return reject('role_forbidden', Http.Forbidden);
  }

  const state = await readCloudNewer(supabase, row.id);

  return json({ ...state, path: sandboxPathOf(row.id) }, { status: Http.Ok });
};
