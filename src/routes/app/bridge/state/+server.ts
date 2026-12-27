import { env } from '$env/dynamic/private';
import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { projectsHome } from '$lib/server/dashboard/projects-home';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { webStateOf } from '$lib/server/web-panel/state';
import { webPanelOn } from '$lib/server/web-panel/switch';

const NOT_FOUND = 404;
const UNAUTHORIZED = 401;

export const GET: RequestHandler = async ({ cookies, locals: { safeGetSession, db } }) => {
  if (!webPanelOn(env)) {
    throw error(NOT_FOUND);
  }

  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    throw error(UNAUTHORIZED);
  }

  const { projects } = await projectsHome(client, user.id, cookies.get(ORG_COOKIE) ?? null);

  return json(webStateOf(user.email ?? null, projects), { headers: { 'cache-control': 'no-store' } });
};
