import type { SupabaseClient } from '@supabase/supabase-js';

export const OWN_PLANS_ON = '1';

const ALONE = 1;

export async function isAlone(db: SupabaseClient, orgId: string): Promise<boolean> {
  const { count, error } = await db.from('orgs_members').select('user_id', { count: 'exact', head: true }).eq('org_id', orgId);

  return !error && count === ALONE;
}
