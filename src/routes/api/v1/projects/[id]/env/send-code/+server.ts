import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { mintHandler } from '$lib/server/cloud-env/handlers';
import { keysSendOn } from '$lib/server/cloud-env/send';
import { envDb } from '$lib/server/cloud-env/service-db';
import { ticketStore } from '$lib/server/cloud-sandbox/tarball-live';

export const POST: RequestHandler = ({ request, params }) => mintHandler(request, params.id, { db: envDb, tickets: ticketStore, enabled: keysSendOn(env.KEYS_SEND), secret: env.RELAY_SIGNING_SECRET, nowMs: Date.now });
