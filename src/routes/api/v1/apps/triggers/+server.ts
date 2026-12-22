import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { OrgAction } from '$lib/org-roles';
import { teamAccessOf } from '$lib/server/figma/access';
import { catalogOf } from '$lib/server/app-events/host-apps';
import { eventsAvailable, triggerPort } from '$lib/server/app-events/instance';

const BAD_GATEWAY = 502;

export const GET: RequestHandler = async ({ request, url }) => {
  const access = await teamAccessOf(request, url, OrgAction.ManageApps);
  if (access instanceof Response) {
    return access;
  }
  if (!eventsAvailable()) {
    return json({ available: false, apps: [] });
  }

  try {
    return json({ available: true, apps: await catalogOf(triggerPort(), access.orgId) });
  } catch {
    return json({ error: 'apps_unavailable' }, { status: BAD_GATEWAY });
  }
};
