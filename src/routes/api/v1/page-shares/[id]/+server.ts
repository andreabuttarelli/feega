import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { Http, reject } from '$lib/server/cloud/access';
import { revokeShare } from '$lib/server/page-shares/page-shares';

export const DELETE: RequestHandler = async ({ request, params }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }

  const { supabase, user } = opened.call;

  return (await revokeShare(supabase, params.id, user.id)) ? json({ revoked: true }, { status: Http.Ok }) : reject('not_found', Http.NotFound);
};
