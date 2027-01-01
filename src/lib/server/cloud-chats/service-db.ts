import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleDb } from '$lib/server/db/client';
import { SERVICE_ROLE_USES } from '$lib/server/db/service-role-uses';

const CHATS_PATH = 'src/lib/server/cloud-chats/service-db.ts';

export function chatsDb(): SupabaseClient {
  const use = SERVICE_ROLE_USES.find((entry) => entry.path.startsWith(CHATS_PATH));
  if (!use) {
    throw new Error(`service role use missing: ${CHATS_PATH}`);
  }

  return createServiceRoleDb(use) as unknown as SupabaseClient;
}
