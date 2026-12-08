import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cloudSecret } from '$lib/server/cloud-vm/config';
import { openSite } from '$lib/server/site-edit/access';
import { Http } from '$lib/server/site-edit/handlers';
import { signPreview } from '$lib/server/site-edit/preview-token';

export const PREVIEW_PATH = '/studio/preview';

export const POST: RequestHandler = async ({ request }) => {
  const body = await request.json().catch(() => null);
  const { studio, error } = await openSite(request, body?.origin);
  if (error) {
    return error;
  }
  const route = typeof body?.route === 'string' && body.route.startsWith('/') ? body.route : '/';
  const token = signPreview({ origin: studio.site.origin, route }, cloudSecret());

  return json({ ok: true, url: `${PREVIEW_PATH}?t=${token}` }, { status: Http.Ok });
};
