import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { bearerOf } from '$lib/server/api/bearer-page';
import { acceptInvite, type AcceptOutcome } from '$lib/server/tenancy/bootstrap';
import { setActiveOrg } from '$lib/server/repos/orgs';
import { ProductEvent, track } from '$lib/server/product-events/track';
import type { RequestHandler } from './$types';

const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;

const REFUSAL_STATUS: Record<Exclude<AcceptOutcome['outcome'], 'accepted'>, number> = {
  invalid: HTTP_NOT_FOUND,
  wrong_email: HTTP_FORBIDDEN,
  expired: HTTP_GONE,
  used: HTTP_GONE
};

const bodySchema = z.object({ token: z.string().min(1) });

export const POST: RequestHandler = async ({ request }) => {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const body = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!body.success) {
    return json({ error: 'invalid_body' }, { status: HTTP_BAD_REQUEST });
  }

  const { user, db } = bearer;
  const result = await acceptInvite({ token: body.data.token, userId: user.id, email: user.email ?? '' });
  if (result.outcome !== 'accepted') {
    return json({ error: result.outcome }, { status: REFUSAL_STATUS[result.outcome] });
  }

  await track(ProductEvent.TeamInviteAccepted, { userId: user.id, orgId: result.orgId }, { role: result.role });
  await setActiveOrg(db, { userId: user.id, orgId: result.orgId });
  return json({ org_id: result.orgId, role: result.role, already: result.already });
};
