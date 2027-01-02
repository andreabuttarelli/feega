import { json } from '@sveltejs/kit';
import { bearerOf, ORG_PARAM } from '$lib/server/api/bearer-page';
import { usageDb } from '$lib/server/ai-credits/ledger-db';
import { usageByPerson } from '$lib/server/ai-credits/usage-by-person';
import { can, OrgAction } from '$lib/org-roles';
import { orgRoleOf } from '$lib/server/cloud/access';
import type { RequestHandler } from './$types';

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const SINCE_PARAM = 'since';
const DEFAULT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const DIGITS_ONLY = /^\d+$/;

const parseSince = (raw: string | null): number | null => {
  if (!raw) {
    return Date.now() - DEFAULT_WINDOW_MS;
  }

  const value = DIGITS_ONLY.test(raw) ? Number(raw) : Date.parse(raw);

  return Number.isNaN(new Date(value).getTime()) ? null : value;
};

export const GET: RequestHandler = async ({ request, url }) => {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const orgId = url.searchParams.get(ORG_PARAM);
  if (!orgId) {
    return json({ error: 'missing_org' }, { status: HTTP_BAD_REQUEST });
  }

  const sinceMs = parseSince(url.searchParams.get(SINCE_PARAM));
  if (sinceMs === null) {
    return json({ error: 'invalid_since' }, { status: HTTP_BAD_REQUEST });
  }

  const { db, user } = bearer;
  const { data: visible } = await db.from('orgs').select('id').eq('id', orgId).maybeSingle();
  if (!visible) {
    return json({ error: 'no_organization' }, { status: HTTP_NOT_FOUND });
  }

  const role = await orgRoleOf(db, orgId, user.id);
  if (!role) {
    return json({ error: 'no_organization' }, { status: HTTP_NOT_FOUND });
  }

  const rows = await usageByPerson(usageDb(), orgId, sinceMs);
  const usage = can(role, OrgAction.Billing) ? rows : rows.filter((row) => row.person === user.id);

  return json({ data: { orgId, since: new Date(sinceMs).toISOString(), usage } });
};
