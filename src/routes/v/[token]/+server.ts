import type { RequestHandler } from './$types';
import { pageShareDb } from '$lib/server/page-shares/public-db';
import { PAGE_SHARE_CSP, publicShare } from '$lib/server/page-shares/page-shares';

const NOT_FOUND = 404;

export const GET: RequestHandler = async ({ params }) => {
  const page = await publicShare(pageShareDb(), params.token);
  if (!page) {
    return new Response('Not found', { status: NOT_FOUND });
  }

  return new Response(page.html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': PAGE_SHARE_CSP,
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex, nofollow',
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store'
    }
  });
};
