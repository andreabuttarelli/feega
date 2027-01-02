import { json } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PROOF_HEADER } from '../../../../packages/share-protocol/src/host-proof';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { bodyOf, Http, reject } from './access';
import { issueHostToken, Link } from './host-link';
import { checkOwner, Owner } from './host-owner';
import { isSid } from './sid';

const HOST_LINK_PATH = 'src/lib/server/cloud/host-link-db.ts';

function linkDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(HOST_LINK_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${HOST_LINK_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

const REFUSED: Record<Exclude<Link, Link.Token | Link.Waiting>, { error: string; status: Http }> = {
  [Link.Refused]: { error: 'invalid_proof', status: Http.Unauthorized },
  [Link.RemoteOff]: { error: 'remote_off', status: Http.Forbidden },
  [Link.Revoked]: { error: 'host_revoked', status: Http.Gone },
  [Link.NotConfigured]: { error: 'relay_not_configured', status: Http.ServerError },
  [Link.BadProjects]: { error: 'invalid_projects', status: Http.BadRequest }
};

const HTTP_ACCEPTED = 202;

export async function hostTokenHandler(request: Request, id: string, db: () => SupabaseClient = linkDb): Promise<Response> {
  if (!isSid(id)) {
    return reject('invalid_proof', Http.Unauthorized);
  }

  const body = await bodyOf(request);
  const issued = await issueHostToken(db(), { id, proof: request.headers.get(PROOF_HEADER) ?? '', version: typeof body.version === 'string' ? body.version : null, platform: typeof body.platform === 'string' ? body.platform : null, projects: body.projects }, new Date());
  if (issued.link === Link.Token) {
    return json({ token: issued.token, origin: issued.origin, expiresIn: issued.expiresIn }, { status: Http.Ok });
  }
  if (issued.link === Link.Waiting) {
    return json({ status: Link.Waiting }, { status: HTTP_ACCEPTED });
  }

  const { error, status } = REFUSED[issued.link];

  return reject(error, status);
}

export async function hostOwnerHandler(request: Request, id: string, db: () => SupabaseClient = linkDb): Promise<Response> {
  if (!isSid(id)) {
    return reject('invalid_proof', Http.Unauthorized);
  }

  const body = await bodyOf(request);
  const asked = await checkOwner(db(), { id, proof: request.headers.get(PROOF_HEADER) ?? '', grant: typeof body.grant === 'string' ? body.grant : undefined, userId: typeof body.userId === 'string' ? body.userId : undefined }, new Date());
  if (asked.owner === Owner.No) {
    return reject('not_the_owner', Http.Forbidden);
  }

  return json({ userId: asked.userId, grantId: asked.grantId }, { status: Http.Ok });
}
