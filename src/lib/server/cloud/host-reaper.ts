import { json } from '@sveltejs/kit';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cronAuthorized } from '$lib/server/cron-auth';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';
import { Http } from './access';
import { revokeStaleHosts } from './host-live';

const HOST_REAPER_PATH = 'src/lib/server/cloud/host-reaper.ts';

function reaperDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(HOST_REAPER_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${HOST_REAPER_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}

export async function reapHostsHandler(request: Request, db: () => SupabaseClient = reaperDb): Promise<Response> {
  if (!cronAuthorized(request)) {
    return new Response('Unauthorized', { status: Http.Unauthorized });
  }

  const revoked = await revokeStaleHosts(db(), new Date());

  return json({ revoked });
}
