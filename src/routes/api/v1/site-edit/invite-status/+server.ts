import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { adoptTeamGrant } from '$lib/server/github-account/team-live';
import { Http } from '$lib/server/site-edit/handlers';
import { inviteStatus } from '$lib/server/site-edit/invite-flow';

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user, orgId } = opened.call;
  await adoptTeamGrant(orgId);

  return json({ ok: true, ...(await inviteStatus(supabase, user.id, orgId)) }, { status: Http.Ok });
};
