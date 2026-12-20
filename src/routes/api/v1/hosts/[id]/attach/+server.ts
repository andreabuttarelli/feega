import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { Http, reject } from '$lib/server/cloud/access';
import { visitorAuthUrl } from '$lib/server/cloud/hosts';
import { enrol } from '$lib/server/cloud/host-registry';
import { openHostCall } from '$lib/server/cloud/host-call';
import { relayKey } from '$lib/server/cloud/relay-key';
import { peopleOf } from '$lib/server/cloud/sessions';
import { Audience, signToken } from '$lib/server/cloud/token';

const TICKET_TTL_S = 60;
const CLIENT_TOKEN_TTL_S = 10 * 60;
const MS_PER_SECOND = 1000;
const HOME = '/';

export const POST: RequestHandler = async ({ request, params }) => {
  const opened = await openHostCall(request, params.id);
  if (opened instanceof Response) {
    return opened;
  }

  const key = relayKey();
  if (!key) {
    return reject('relay_not_configured', Http.ServerError);
  }

  const { call, host, role } = opened;
  await enrol(call.supabase, host, call.user.id, role);

  const person = (await peopleOf(call.supabase, [call.user.id])).get(call.user.id);
  const now = Math.floor(Date.now() / MS_PER_SECOND);
  const claims = { sid: host.id, role, sub: call.user.id, org: host.org_id, exp: now + TICKET_TTL_S, sx: now + CLIENT_TOKEN_TTL_S, aud: Audience.Auth, name: person?.name, ...(person?.avatar && { avatar: person.avatar }) };
  const token = await signToken(claims, key);

  const fragment = host.public_key ? `#hk=${host.public_key}` : '';

  return json({ url: `${visitorAuthUrl(host.id, token, HOME)}${fragment}`, role, expiresIn: CLIENT_TOKEN_TTL_S, hostKey: host.public_key ?? null }, { status: Http.Ok });
};
