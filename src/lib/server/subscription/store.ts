import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import type { SubscriptionRow, SubscriptionStore } from './synced-subscription';

const SYNCED_VIEW = 'billing_subscriptions';

export function subscriptionStore(db: Db): SubscriptionStore {
  return {
    ofOrg: async (orgId) => {
      const { data, error } = await (db as unknown as SupabaseClient).from(SYNCED_VIEW).select('*').eq('org_id', orgId).maybeSingle();
      if (error) {
        throw new Error(`synced subscription unreadable for ${orgId}: ${error.message}`);
      }

      return (data as SubscriptionRow | null) ?? null;
    }
  };
}
