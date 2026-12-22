import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';
import { appDb, appStoreOf } from '$lib/server/app-events/app-db';
import { handleAppEvent } from '$lib/server/app-events/event-handler';

export const POST: RequestHandler = ({ request }) => handleAppEvent(request, { store: appStoreOf(appDb()), secret: env.COMPOSIO_WEBHOOK_SECRET, now: Date.now });
