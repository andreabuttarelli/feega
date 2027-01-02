import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { DASHBOARD_PATH, isReachable } from '$lib/app-routes';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { ENTRY_DEPS, enterApp } from '$lib/server/tenancy/entry';
import { sendsToStudio } from '$lib/server/org-access';
import { emailUnproven } from '$lib/server/auth/old-account';

const SEE_OTHER = 303;
const STUDIO_PATH = '/studio';

export const load: LayoutServerLoad = async ({ url, untrack, cookies, locals: { safeGetSession, db } }) => {
  const pathname = untrack(() => url.pathname);
  if (!isReachable(pathname)) {
    throw redirect(SEE_OTHER, DASHBOARD_PATH);
  }

  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    return { emailUnproven: false };
  }

  const chosenOrg = cookies.get(ORG_COOKIE) ?? null;
  await enterApp(client, ENTRY_DEPS, user, chosenOrg);
  if (await sendsToStudio(client, user.id, chosenOrg)) {
    throw redirect(SEE_OTHER, STUDIO_PATH);
  }

  return { emailUnproven: emailUnproven(user) };
};
