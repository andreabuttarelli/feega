import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const PAGE_SHARE_USE_PATH = 'src/lib/server/page-shares/public-db.ts';

export function pageShareDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(PAGE_SHARE_USE_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${PAGE_SHARE_USE_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}
