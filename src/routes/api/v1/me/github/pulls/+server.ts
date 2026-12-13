import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { can, OrgAction } from '$lib/org-roles';
import { bearerOf, ORG_PARAM } from '$lib/server/api/bearer-page';
import { openPullFor } from '$lib/server/github-account/open-pull';
import { teamHubOf } from '$lib/server/github-account/team-live';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';

const NO_TEAM = 404;
const FORBIDDEN = 403;

export const POST: RequestHandler = async ({ request, url }) => {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const membership = chooseOrg(await listMemberships(bearer.db, bearer.user.id), url.searchParams.get(ORG_PARAM));
  if (!membership) {
    return json({ error: 'no_team' }, { status: NO_TEAM });
  }
  if (!can(membership.role, OrgAction.UseGithub)) {
    return json({ error: 'forbidden', message: 'Your role cannot open pull requests with the team GitHub.' }, { status: FORBIDDEN });
  }

  const answer = await openPullFor(await teamHubOf(membership.org.id), await request.json().catch(() => null));

  return json(answer.body, { status: answer.status });
};
