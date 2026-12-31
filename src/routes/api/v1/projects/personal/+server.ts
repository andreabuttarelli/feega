import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { openOrg } from '$lib/server/cli-auth';
import { Http, reject } from '$lib/server/cloud/access';
import { ownProjectsOn } from '$lib/server/cloud-sandbox/own-files';
import { Endpoint, refuseUnless } from '$lib/server/org-access';
import { openPersonal } from '$lib/server/projects/personal';

const PERSON_ONLY = 'person_only';

export const POST: RequestHandler = async ({ request }) => {
  if (!ownProjectsOn(env)) {
    return reject('not_found', Http.NotFound);
  }

  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { call } = opened;
  if (call.apiKey) {
    return reject(PERSON_ONLY, Http.Forbidden);
  }

  const refused = await refuseUnless(call, Endpoint.ProjectsList);
  if (refused) {
    return refused;
  }

  return json({ id: await openPersonal(call.supabase, { orgId: call.orgId, userId: call.user.id }, new Date()) });
};
