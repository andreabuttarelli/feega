import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';

export const STORE_GRANT_REF_PREFIX = 'rc:';

export async function storePlanActive(db: Db, orgId: string): Promise<boolean> {
  const { data, error } = await (db as unknown as SupabaseClient)
    .from('credit_ledger')
    .select('id')
    .eq('org_id', orgId)
    .eq('kind', 'grant')
    .eq('source', 'monthly_credits')
    .like('stripe_invoice_id', `${STORE_GRANT_REF_PREFIX}%`)
    .gt('expires_at', new Date().toISOString())
    .limit(1);
  if (error) {
    throw new Error(`store plan unreadable for ${orgId}: ${error.message}`);
  }

  return (data ?? []).length > 0;
}
