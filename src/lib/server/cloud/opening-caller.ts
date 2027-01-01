import type { SupabaseClient } from '@supabase/supabase-js';
import { can, OrgAction } from '$lib/org-roles';
import { Http, orgRoleOf, reject } from './access';
import { relaySecret } from './relay-key';
import { isOrgMember, roleIn, sessionById, type SessionRole, type SessionRow } from './sessions';
import { Audience, TokenCheck, verifyToken, type TokenClaims } from './token';
import { visitorDb } from './visitor-db';

const BEARER = 'Bearer ';

export type OpeningCaller = {
  db: SupabaseClient;
  claims: TokenClaims;
  session: SessionRow;
  projectId: string;
  role: SessionRole;
};

export async function openingCaller(request: Request, action: OrgAction = OrgAction.View): Promise<OpeningCaller | Response> {
  const header = request.headers.get('authorization');
  const secret = relaySecret();
  if (!secret) {
    return reject('not_configured', Http.Unavailable);
  }
  if (!header?.startsWith(BEARER)) {
    return reject('unauthorized', Http.Unauthorized);
  }

  const verdict = await verifyToken(header.slice(BEARER.length), secret);
  if (verdict.check !== TokenCheck.Valid || verdict.claims.aud !== Audience.Opening) {
    return reject('unauthorized', Http.Unauthorized);
  }

  const { claims } = verdict;
  const db = visitorDb();
  const session = await sessionById(db, claims.sid);
  const projectId = session?.team_project_id;
  if (!session || session.org_id !== claims.org || !projectId) {
    return reject('not_found', Http.NotFound);
  }

  const role = await roleIn(db, session, claims.sub);
  if (!role) {
    return reject('forbidden', Http.Forbidden);
  }

  const member = role === 'host' || (await isOrgMember(db, session.org_id, claims.sub));
  if (!member) {
    return reject('forbidden', Http.Forbidden);
  }

  if (role !== 'host' || action !== OrgAction.View) {
    const orgRole = await orgRoleOf(db, session.org_id, claims.sub);
    if (!orgRole || !can(orgRole, action)) {
      return reject('forbidden', Http.Forbidden);
    }
  }

  return { db, claims, session, projectId, role };
}
