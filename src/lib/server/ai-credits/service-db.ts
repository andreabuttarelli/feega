import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const KEYS_PATH = 'src/lib/server/ai-credits/service-db.ts';

export function aiKeysDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(KEYS_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${KEYS_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}
