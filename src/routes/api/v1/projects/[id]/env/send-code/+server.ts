import type { RequestHandler } from './$types';
import { env } from '$env/dynamic/private';
import { mintHandler } from '$lib/server/cloud-env/handlers';
import { envDb } from '$lib/server/cloud-env/service-db';

export const POST: RequestHandler = ({ request, params }) => mintHandler(request, params.id, { db: envDb, secret: env.RELAY_SIGNING_SECRET, nowMs: Date.now });
