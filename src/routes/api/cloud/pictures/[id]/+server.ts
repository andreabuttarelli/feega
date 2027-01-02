import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { OrgAction } from '$lib/org-roles';
import { openingCaller } from '$lib/server/cloud/opening-caller';
import { loadPictureRow } from '$lib/server/cloud-chats/picture-read';
import { pictureKey, pictureStore } from '$lib/server/cloud-chats/picture-deps';
import { isUuid } from '$lib/server/cloud-chats/validate';

const NO_STORE = { 'cache-control': 'private, no-store' };
const LIVE = 'live';

const notFound = () => json({ error: 'not_found' }, { status: 404, headers: NO_STORE });

const isOpen = (caller: { session: { status: string; expires_at: string } }): boolean =>
  caller.session.status === LIVE && Date.parse(caller.session.expires_at) > Date.now();

export const GET: RequestHandler = async ({ request, params }) => {
  const secret = pictureKey();
  if (!secret) {
    return json({ error: 'not_offered' }, { status: 404, headers: NO_STORE });
  }

  const caller = await openingCaller(request, OrgAction.View);
  if (caller instanceof Response) {
    return caller;
  }
  if (!isOpen(caller) || !isUuid(params.id)) {
    return notFound();
  }

  const row = await pictureStore().find(params.id);
  if (!row || row.authorId !== caller.claims.sub || row.projectId !== caller.projectId) {
    return notFound();
  }

  try {
    const loaded = loadPictureRow(row, secret);

    return new Response(new Uint8Array(Buffer.from(loaded.data, 'base64')), { status: 200, headers: { 'content-type': row.mimeType, ...NO_STORE } });
  } catch {
    return json({ error: 'unreadable' }, { status: 500, headers: NO_STORE });
  }
};
