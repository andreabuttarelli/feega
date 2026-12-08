import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { openOrg } from '$lib/server/cli-auth';
import { Http } from '$lib/server/site-edit/handlers';
import { pairingOf, pairingsOf, savePairing } from '$lib/server/site-edit/pairings';

export const GET: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const { supabase, user } = opened.call;

  return json({ ok: true, pairings: await pairingsOf(supabase, user.id) }, { status: Http.Ok });
};

export const PUT: RequestHandler = async ({ request }) => {
  const opened = await openOrg(request);
  if (opened.error) {
    return opened.error;
  }
  const pairing = pairingOf(await request.json().catch(() => null));
  if (!pairing) {
    return json({ ok: false, error: 'origin, repo and branch are required' }, { status: Http.BadRequest });
  }
  const { supabase, user, orgId } = opened.call;
  await savePairing(supabase, { userId: user.id, orgId }, pairing);

  return json({ ok: true }, { status: Http.Ok });
};
