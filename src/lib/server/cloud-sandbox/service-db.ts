import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const SANDBOX_PATH = 'src/lib/server/cloud-sandbox/service-db.ts';

export function sandboxDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(SANDBOX_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${SANDBOX_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}
