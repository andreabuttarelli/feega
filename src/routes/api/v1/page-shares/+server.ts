import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { appOrigin } from '$lib/server/app-url';
import { bodyOf, Http, orgRoleOf, reject } from '$lib/server/cloud/access';
import { createShare, Refusal } from '$lib/server/page-shares/page-shares';
import { can, OrgAction } from '$lib/org-roles';
import { refusalOf } from '$lib/server/cloud-sandbox/edit-gate';

const REFUSAL_STATUS: Record<Refusal, Http> = {
  [Refusal.Title]: Http.BadRequest,
  [Refusal.Html]: Http.BadRequest,
  [Refusal.TooLarge]: Http.BadRequest,
  [Refusal.TooMany]: Http.Conflict
};

export const POST: RequestHandler = async ({ request, url }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user, orgId } = opened.call;
  const role = await orgRoleOf(supabase, orgId, user.id);
  if (!role || !can(role, OrgAction.Edit)) {
    return reject('view_only', Http.Forbidden);
  }

  const refused = await refusalOf(supabase, orgId, user.id);
  if (refused) {
    return refused;
  }

  const body = await bodyOf(request);
  const made = await createShare(supabase, { orgId, userId: user.id, title: typeof body.title === 'string' ? body.title : '', html: typeof body.html === 'string' ? body.html : '' });
  if ('refused' in made) {
    return reject(made.refused, REFUSAL_STATUS[made.refused]);
  }

  return json({ id: made.id, url: `${appOrigin(url)}/v/${made.token}` }, { status: Http.Created });
};
