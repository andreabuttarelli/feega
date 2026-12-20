import type { SupabaseClient } from '@supabase/supabase-js';
import { isMissingTable } from '$lib/server/db/missing-table';
import { PutResult, type StoreSubscriptionPort, type StoreSubscriptionRow } from './store-subscription';

const TABLE = 'billing_store_subscriptions';
const FOREIGN_KEY_VIOLATION = '23503';

export function storeSubscriptionPort(client: SupabaseClient): StoreSubscriptionPort {
  return {
    get: async (orgId) => {
      const { data, error } = await client.from(TABLE).select('*').eq('org_id', orgId).maybeSingle();
      if (isMissingTable(error)) {
        return null;
      }
      if (error) {
        throw new Error(`store subscription unreadable for ${orgId}: ${error.message}`);
      }

      return (data as StoreSubscriptionRow | null) ?? null;
    },
    put: async (row) => {
      const { error } = await client.from(TABLE).upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: 'org_id' });
      if (error?.code === FOREIGN_KEY_VIOLATION) {
        return PutResult.UnknownOrg;
      }
      if (error) {
        throw new Error(`store subscription unwritable for ${row.org_id}: ${error.message}`);
      }

      return PutResult.Saved;
    },
    remove: async (orgId) => {
      const { error } = await client.from(TABLE).delete().eq('org_id', orgId);
      if (error) {
        throw new Error(`store subscription undeletable for ${orgId}: ${error.message}`);
      }
    }
  };
}
