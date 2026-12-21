import { json } from '@sveltejs/kit';
import { bearerOf, ORG_PARAM } from '$lib/server/api/bearer-page';
import { mayBill } from '$lib/server/org-billing';
import { entitlementOfSources } from '$lib/server/subscription/paid-source';
import { readSources } from '$lib/server/subscription/paid-source-db';
import type { RequestHandler } from './$types';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

export const GET: RequestHandler = async ({ request, url }) => {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const orgId = url.searchParams.get(ORG_PARAM);
  if (!orgId) {
    return json({ error: 'missing_org' }, { status: HTTP_BAD_REQUEST });
  }

  const { db, user } = bearer;
  const { data: visible } = await db.from('orgs').select('id').eq('id', orgId).maybeSingle();
  if (!visible) {
    return json({ error: 'no_organization' }, { status: HTTP_NOT_FOUND });
  }

  const nowMs = Date.now();
  const [sources, canBuy] = await Promise.all([readSources(db, orgId, nowMs), mayBill(db, orgId, user.id)]);
  const { source } = entitlementOfSources({ sources, freeWindowOpen: false, nowMs });

  return json({ data: { orgId, pro: source !== null, source, canBuy } });
};
