import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { cronAuthorized } from '$lib/server/cron-auth';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { purgeOf, purgeUsageEvents, type PurgeDb } from './retention';

const RETENTION_PATH = 'src/lib/server/telemetry/retention-handler.ts';
const UNAUTHORIZED = 401;

function purgeDb(): PurgeDb {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(RETENTION_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${RETENTION_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as PurgeDb;
}

export async function purgeHandler(request: Request, db: () => PurgeDb = purgeDb): Promise<Response> {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: UNAUTHORIZED });
  }

  return json(await purgeUsageEvents(db(), new Date(), purgeOf(env.USAGE_RETENTION_PURGE)));
}
