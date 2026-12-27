import { env } from '$env/dynamic/private';
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { webPanelOn } from '$lib/server/web-panel/switch';
import { projectsHome } from '$lib/server/dashboard/projects-home';
import { ORG_COOKIE } from '$lib/server/tenancy/context';

const SEE_OTHER = 303;
const PANEL_PATH = '/app/panel';

export const load: PageServerLoad = async ({ cookies, locals: { safeGetSession, db } }) => {
  if (webPanelOn(env)) {
    throw redirect(SEE_OTHER, PANEL_PATH);
  }

  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    return { projects: [], subscribed: false };
  }

  return projectsHome(client, user.id, cookies.get(ORG_COOKIE) ?? null);
};
