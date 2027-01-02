import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { billedCaller } from '$lib/server/cloud-sandbox/machine-auth-db';
import { creditUse, useGroupOf } from '$lib/server/credit-use';

const HTTP_BAD_REQUEST = 400;

export const GET: RequestHandler = async ({ request, url }) => {
  const call = await billedCaller(request);
  if (call instanceof Response) {
    return call;
  }

  const by = useGroupOf(url.searchParams.get('by'));
  if (!by) {
    return json({ error: 'by must be day, week or month' }, { status: HTTP_BAD_REQUEST });
  }

  return json({ by, periods: await creditUse(call.db, call.orgId, by) });
};
