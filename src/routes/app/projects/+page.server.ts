import type { PageServerLoad } from './$types';
import { projectsHome } from '$lib/server/dashboard/projects-home';
import { ORG_COOKIE } from '$lib/server/tenancy/context';

export const load: PageServerLoad = async ({ cookies, locals: { safeGetSession, db } }) => {
  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    return { projects: [], subscribed: false };
  }

  return projectsHome(client, user.id, cookies.get(ORG_COOKIE) ?? null);
};
