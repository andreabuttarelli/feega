import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isEnded } from '$lib/cloud/links';
import { Http, openSessionCall, reject } from '$lib/server/cloud/access';
import { relayKey } from '$lib/server/cloud/relay-key';
import { peopleClaimOf } from '$lib/server/cloud/people-limit';
import { Audience, signToken } from '$lib/server/cloud/token';

const TICKET_TTL_S = 60;
const MS_PER_SECOND = 1000;

export const POST: RequestHandler = async ({ request, params }) => {
  const opened = await openSessionCall(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const { session, call } = opened;
  if (session.host_user_id !== call.user.id) {
    return reject('host_only', Http.Forbidden);
  }

  const now = new Date();
  if (isEnded(session, now)) {
    return reject('session_ended', Http.Conflict);
  }

  const key = relayKey();
  if (!key) {
    return reject('relay_not_configured', Http.ServerError);
  }

  const exp = Math.floor(now.getTime() / MS_PER_SECOND) + TICKET_TTL_S;
  const sx = Math.floor(new Date(session.expires_at).getTime() / MS_PER_SECOND);
  const ticket = await signToken({ sid: session.id, role: 'host', sub: call.user.id, org: call.orgId, exp, sx, aud: Audience.Host, ...(await peopleClaimOf(call.supabase, call.orgId)) }, key);

  return json({ ticket, expiresIn: TICKET_TTL_S }, { status: Http.Ok });
};
