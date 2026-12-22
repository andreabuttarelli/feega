import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { DASHBOARD_PATH, isReachable } from '$lib/app-routes';
import { ORG_COOKIE } from '$lib/server/tenancy/context';
import { TOUR_PATH } from '$lib/onboarding/tour';
import { tourSeen } from '$lib/server/onboarding/tour';
import { sendsToStudio } from '$lib/server/org-access';
import { emailUnproven } from '$lib/server/auth/old-account';
import { onboardingPathFor } from '$lib/server/onboarding/onboarding';

const SEE_OTHER = 303;
const STUDIO_PATH = '/studio';

export const load: LayoutServerLoad = async ({ url, untrack, cookies, locals: { safeGetSession, db } }) => {
  const { pathname, search } = untrack(() => ({ pathname: url.pathname, search: url.search }));
  if (!isReachable(pathname)) {
    throw redirect(SEE_OTHER, DASHBOARD_PATH);
  }

  const { user } = await safeGetSession();
  const client = user ? await db() : null;
  if (!user || !client) {
    return { emailUnproven: false };
  }

  const chosenOrg = cookies.get(ORG_COOKIE) ?? null;
  const [onboarding, toStudio, seenTour] = await Promise.all([
    onboardingPathFor(client, user, chosenOrg, `${pathname}${search}`),
    sendsToStudio(client, user.id, chosenOrg),
    tourSeen(client, user.id)
  ]);

  if (onboarding) {
    throw redirect(SEE_OTHER, onboarding);
  }

  if (toStudio) {
    throw redirect(SEE_OTHER, STUDIO_PATH);
  }

  if (!seenTour) {
    throw redirect(SEE_OTHER, TOUR_PATH);
  }

  return { emailUnproven: emailUnproven(user) };
};
