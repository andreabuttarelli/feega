import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Http, reject } from '$lib/server/cloud/access';
import { openHostCall } from '$lib/server/cloud/host-call';
import { relayKey } from '$lib/server/cloud/relay-key';
import { Audience, signToken } from '$lib/server/cloud/token';

const TICKET_TTL_S = 60;
const HOST_SESSION_S = 24 * 60 * 60;
const MS_PER_SECOND = 1000;

export const POST: RequestHandler = async ({ request, params }) => {
  const opened = await openHostCall(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const { call, host } = opened;
  if (host.owner_user_id !== call.user.id) {
    return reject('owner_only', Http.Forbidden);
  }

  const key = relayKey();
  if (!key) {
    return reject('relay_not_configured', Http.ServerError);
  }

  const now = Math.floor(Date.now() / MS_PER_SECOND);
  const ticket = await signToken({ sid: host.id, role: 'host', sub: call.user.id, org: host.org_id, exp: now + TICKET_TTL_S, sx: now + HOST_SESSION_S, aud: Audience.Host }, key);

  return json({ ticket, expiresIn: TICKET_TTL_S }, { status: Http.Ok });
};
