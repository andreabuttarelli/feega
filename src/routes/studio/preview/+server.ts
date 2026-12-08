import type { RequestHandler } from './$types';
import { cloudSecret } from '$lib/server/cloud-vm/config';
import { Http } from '$lib/server/site-edit/handlers';
import { fetchLive, policyOf, previewHtml } from '$lib/server/site-edit/live-page';
import { openPreview } from '$lib/server/site-edit/preview-token';

export const RUNTIME_PATH = '/studio/runtime.js';

const HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "sandbox allow-scripts allow-forms; frame-ancestors 'self'",
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer'
};

const page = (body: string, status: number) => new Response(body, { status, headers: HEADERS });

export const GET: RequestHandler = async ({ url }) => {
  const look = openPreview(url.searchParams.get('t') ?? '', cloudSecret());
  if (!look) {
    return page('This preview link expired. Reload Studio.', Http.Forbidden);
  }
  const live = await fetchLive(look.origin, look.route, policyOf(process.env));
  if (!live.ok) {
    return page(live.error, Http.Unavailable);
  }

  return page(previewHtml(live.html, look.origin, look.route, `${url.origin}${RUNTIME_PATH}`), Http.Ok);
};
