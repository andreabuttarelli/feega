import { env } from '$env/dynamic/private';
import { randomBytes } from 'node:crypto';
import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { panelPage } from '$lib/server/web-panel/page';
import { webPanelOn } from '$lib/server/web-panel/switch';

const NOT_FOUND = 404;
const SEE_OTHER = 303;

export const GET: RequestHandler = async ({ locals: { safeGetSession } }) => {
  if (!webPanelOn(env)) {
    throw error(NOT_FOUND);
  }

  const { user } = await safeGetSession();
  if (!user) {
    throw redirect(SEE_OTHER, '/login');
  }

  const { html, csp } = panelPage(randomBytes(16).toString('base64'));

  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp, 'cache-control': 'no-store' } });
};
