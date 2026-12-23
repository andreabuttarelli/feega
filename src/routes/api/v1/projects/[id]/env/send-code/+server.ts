import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { mintHandler } from '$lib/server/cloud-env/handlers';
import { envDb } from '$lib/server/cloud-env/service-db';
import { ticketStore } from '$lib/server/cloud-sandbox/tarball-live';

export const POST: RequestHandler = ({ request, params }) => mintHandler(request, params.id, { db: envDb, tickets: ticketStore, secret: env.RELAY_SIGNING_SECRET, nowMs: Date.now });
