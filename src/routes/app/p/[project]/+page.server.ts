import { redirect } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { PageServerLoad } from './$types';
import { cloudEntry } from '$lib/server/cloud/entry';
import { Requested } from '$lib/cloud/client/runtime';
import { sandboxEntryPath } from '$lib/server/cloud-sandbox/entry';
import { currencyOfRequest } from '$lib/server/currency';
import { listMemberships } from '$lib/server/repos/orgs';
import { chooseOrg, ORG_COOKIE } from '$lib/server/tenancy/context';
import { loginPathFor } from '$lib/return-path';
import { NEW_PROJECT, repoOfSlug } from '$lib/projects/paths';
import { PROJECTS_PATH } from '$lib/settings/paths';

const SEE_OTHER = 303;
const FORCE_PARAM = 'runtime';
const REQUESTED: Record<string, Requested> = { sandbox: Requested.Sandbox, browser: Requested.Browser };

export const load: PageServerLoad = async ({ params, url, cookies, request, locals: { safeGetSession, db } }) => {
  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    throw redirect(SEE_OTHER, loginPathFor(url));
  }

  const repo = repoOfSlug(params.project);
  if (params.project !== NEW_PROJECT && !repo) {
    throw redirect(SEE_OTHER, PROJECTS_PATH);
  }

  const chosen = cookies.get(ORG_COOKIE) ?? null;
  const org = repo ? chooseOrg(await listMemberships(client, user.id), chosen) : null;
  const target =
    org && repo ? await sandboxEntryPath({ db: client as never, orgId: org.org.id, repo, requested: REQUESTED[url.searchParams.get(FORCE_PARAM) ?? ''] ?? Requested.None, env, nowMs: Date.now() }).catch(() => null) : null;
  if (target) {
    throw redirect(SEE_OTHER, target);
  }

  const entry = await cloudEntry(client, user.id, chosen);

  return { ...entry, teamBanner: entry.teamBanner && { ...entry.teamBanner, currency: currencyOfRequest(request) } };
};
