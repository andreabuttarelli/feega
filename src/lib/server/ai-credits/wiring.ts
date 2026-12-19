import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import type { OrgRole } from '$lib/org-roles';
import { planEntitlement } from './entitlement';
import { openRouterKeys } from './openrouter-client';
import type { OrgAiKeyDeps } from './org-ai-key';
import type { RoleReader } from './ports';
import { aiKeysDb } from './service-db';
import { dbKeyStore } from './store';

export function dbRoles(db: SupabaseClient): RoleReader {
  return {
    async roleOf(orgId, userId) {
      const { data } = await db.from('orgs_members').select('role').eq('org_id', orgId).eq('user_id', userId).maybeSingle();

      return (data as { role: OrgRole } | null)?.role ?? null;
    }
  };
}

export function aiKeyDeps(userDb: SupabaseClient): OrgAiKeyDeps {
  const managementKey = env.OPENROUTER_MANAGEMENT_KEY;
  if (!managementKey) {
    throw new Error('OPENROUTER_MANAGEMENT_KEY not configured');
  }

  return {
    roles: dbRoles(userDb),
    entitlement: planEntitlement(userDb),
    store: dbKeyStore(aiKeysDb()),
    keys: openRouterKeys({ managementKey, fetch })
  };
}
