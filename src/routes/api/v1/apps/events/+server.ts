import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { appDb, appStoreOf } from '$lib/server/app-events/app-db';
import { handleAppEvent } from '$lib/server/app-events/event-handler';
import { proactiveDb, proactiveStoreOf } from '$lib/server/proactive/db-store';
import { hearEvent } from '$lib/server/proactive/events';
import { switchedOn } from '$lib/server/proactive/rules';

export const POST: RequestHandler = ({ request }) =>
  handleAppEvent(request, { store: appStoreOf(appDb()), secret: env.COMPOSIO_EVENTS_SECRET, now: Date.now, ...(switchedOn(env) && { heard: (event) => hearEvent(proactiveStoreOf(proactiveDb()), event) }) });
