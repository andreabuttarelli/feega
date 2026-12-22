import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { cronAuthorized } from '$lib/server/cron-auth';
import { appDb, appStoreOf } from '$lib/server/app-events/app-db';
import { eventsAvailable, triggerPort } from '$lib/server/app-events/instance';
import { Check, syncOrg } from '$lib/server/app-events/sync';

const UNAUTHORIZED = 401;

export const GET: RequestHandler = async ({ request }) => {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: UNAUTHORIZED });
  }
  if (!eventsAvailable()) {
    return json({ skipped: 'app_events_not_configured' });
  }

  const store = appStoreOf(appDb());
  const port = triggerPort();
  const failed: string[] = [];
  const reports: Record<string, unknown> = {};
  for (const orgId of await store.orgs()) {
    try {
      reports[orgId] = await syncOrg({ store, port }, orgId, Check.Remote);
    } catch {
      failed.push(orgId);
    }
  }

  return json({ orgs: Object.keys(reports).length, failed: failed.length });
};
