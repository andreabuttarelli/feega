import type { SupabaseClient } from '@supabase/supabase-js';

export const OWN_PLANS_OFF = '0';

const AGENT_LIST = /^[a-z]+(,[a-z]+)*$/;

const ALONE = 1;

export async function isAlone(db: SupabaseClient, orgId: string): Promise<boolean> {
  const { count, error } = await db.from('orgs_members').select('user_id', { count: 'exact', head: true }).eq('org_id', orgId);

  return !error && count === ALONE;
}

export function ownPlansOf(db: SupabaseClient, setting: string | undefined): ((orgId: string) => Promise<string>) | null {
  if (!setting || !AGENT_LIST.test(setting)) {
    return null;
  }

  return async (orgId) => ((await isAlone(db, orgId)) ? setting : OWN_PLANS_OFF);
}
