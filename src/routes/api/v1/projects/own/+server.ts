import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { openOrg } from '$lib/server/cli-auth';
import { bodyOf, Http, reject } from '$lib/server/cloud/access';
import { ownProjectsOn } from '$lib/server/cloud-sandbox/own-files';
import { Endpoint, refuseUnless } from '$lib/server/org-access';
import { createOwnProject } from '$lib/server/projects/own-project';
import { whoIs } from '$lib/server/projects/who';

const MIN_NAME = 1;
const MAX_NAME = 80;

function parseName(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const name = raw.trim();

  return name.length >= MIN_NAME && name.length <= MAX_NAME ? name : null;
}

export const POST: RequestHandler = async ({ request }) => {
  if (!ownProjectsOn(env)) {
    return reject('not_found', Http.NotFound);
  }

  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const refusal = await refuseUnless(opened.call, Endpoint.ProjectsList);
  if (refusal) {
    return refusal;
  }

  const name = parseName((await bodyOf(request)).name);
  if (!name) {
    return reject('invalid_name', Http.BadRequest);
  }

  const { supabase, user, orgId } = opened.call;
  const id = await createOwnProject(supabase, orgId, await whoIs(supabase, user.id), name, new Date());

  return json({ id }, { status: Http.Created });
};
