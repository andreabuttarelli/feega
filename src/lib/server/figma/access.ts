import { json } from '@sveltejs/kit';
import type { User } from '@supabase/supabase-js';
import { ORG_PARAM, bearerOf } from '$lib/server/api/bearer-page';
import { listMemberships } from '$lib/server/repos/orgs';
import { can, type OrgAction, type OrgRole } from '$lib/org-roles';

const FORBIDDEN = 403;
const NOT_FOUND = 404;

export type TeamAccess = { orgId: string; orgName: string; role: OrgRole; userName: string; userId: string };

const nameOf = (user: User): string => String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.email ?? 'a teammate');

export async function teamAccessOf(request: Request, url: URL, action: OrgAction | null): Promise<TeamAccess | Response> {
  const bearer = await bearerOf(request);
  if (bearer instanceof Response) {
    return bearer;
  }

  const memberships = await listMemberships(bearer.db, bearer.user.id);
  const asked = url.searchParams.get(ORG_PARAM);
  const membership = asked ? memberships.find((m) => m.org.id === asked) : memberships[0];
  if (!membership) {
    return json({ error: asked ? 'not_a_member' : 'no_team' }, { status: asked ? FORBIDDEN : NOT_FOUND });
  }
  if (action && !can(membership.role, action)) {
    return json({ error: 'forbidden' }, { status: FORBIDDEN });
  }

  return { orgId: membership.org.id, orgName: membership.org.name, role: membership.role, userName: nameOf(bearer.user), userId: bearer.user.id };
}
