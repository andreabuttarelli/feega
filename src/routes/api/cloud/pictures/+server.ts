import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { readBodyLimited } from '../../../../../packages/limited-body/src';
import { OrgAction } from '$lib/org-roles';
import { Http, reject } from '$lib/server/cloud/access';
import { openingCaller } from '$lib/server/cloud/opening-caller';
import { MAX_REQUEST_BYTES, PictureFault, readPicture } from '$lib/server/cloud-chats/picture';
import { pictureKey, pictureStore } from '$lib/server/cloud-chats/picture-deps';
import { sealPicture } from '$lib/server/cloud-chats/seal';

const VIEWER = 'viewer';
const LIVE = 'live';
const NO_STORE = { 'cache-control': 'private, no-store' };

export const POST: RequestHandler = async ({ request }) => {
  const secret = pictureKey();
  if (!secret) {
    return json({ error: 'not_offered' }, { status: 404, headers: NO_STORE });
  }

  const caller = await openingCaller(request, OrgAction.Edit);
  if (caller instanceof Response) {
    return caller;
  }
  const open = caller.session.status === LIVE && Date.parse(caller.session.expires_at) > Date.now();
  if (!open) {
    return reject('not_found', Http.NotFound);
  }
  if (caller.role === VIEWER) {
    return reject('forbidden', Http.Forbidden);
  }

  const bytes = await readBodyLimited(request, MAX_REQUEST_BYTES);
  if (bytes === null) {
    return reject('too_large', Http.TooLarge);
  }

  const read = readPicture(bytes);
  if (!read.ok) {
    return reject(read.fault === PictureFault.TooLarge ? 'too_large' : 'invalid_picture', read.fault === PictureFault.TooLarge ? Http.TooLarge : Http.BadRequest);
  }

  const id = crypto.randomUUID();
  const sealed = sealPicture(bytes, secret, { projectId: caller.projectId, authorId: caller.claims.sub, pictureId: id });
  await pictureStore().insert({
    id,
    orgId: caller.session.org_id,
    projectId: caller.projectId,
    authorId: caller.claims.sub,
    mimeType: read.mime,
    sealed,
    nowIso: new Date().toISOString()
  });

  return json({ id, mimeType: read.mime }, { status: 200, headers: NO_STORE });
};
