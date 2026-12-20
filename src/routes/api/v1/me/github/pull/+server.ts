import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { bearerOf, ORG_PARAM } from '$lib/server/api/bearer-page';
import { teamGithubOf } from '$lib/server/github-account/team-live';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg } from '$lib/server/tenancy/context';

enum Http {
  BadRequest = 400,
  NotFound = 404,
  BadGateway = 502
}

const REPO = /^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/;

export const GET: RequestHandler = async ({ request, url }) => {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const repo = url.searchParams.get('repo') ?? '';
  const branch = url.searchParams.get('branch') ?? '';
  if (!REPO.test(repo) || !branch) {
    return json({ error: 'bad_request' }, { status: Http.BadRequest });
  }

  const membership = chooseOrg(await listMemberships(bearer.db, bearer.user.id), url.searchParams.get(ORG_PARAM));
  if (!membership) {
    return json({ error: 'no_team' }, { status: Http.NotFound });
  }

  const hub = await teamGithubOf(membership.org.id);
  if (!hub) {
    return json({ pull: null });
  }

  try {
    return json({ pull: await hub.pullOf(repo, branch) });
  } catch {
    return json({ error: 'github_unavailable' }, { status: Http.BadGateway });
  }
};
