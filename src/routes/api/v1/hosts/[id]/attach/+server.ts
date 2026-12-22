import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Http, reject } from '$lib/server/cloud/access';
import { attachTo, CLIENT_TOKEN_TTL_S } from '$lib/server/cloud/host-attach';
import { openHostCall } from '$lib/server/cloud/host-call';

export const POST: RequestHandler = async ({ request, params }) => {
  const opened = await openHostCall(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const { call, host, role } = opened;
  const attached = await attachTo(call.supabase, host, call.user.id, role);
  if (!attached) {
    return reject('relay_not_configured', Http.ServerError);
  }

  return json({ url: attached.url, role, expiresIn: CLIENT_TOKEN_TTL_S, hostKey: attached.hostKey, ownerGrant: attached.ownerGrant }, { status: Http.Ok });
};
