import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { allCloudPriceIds } from '$lib/server/cloud-price-env';
import { cloudPlanActive } from '$lib/server/ai-credits/cloud-plan';
import { subscriptionStore } from '$lib/server/subscription/store';
import { cloudSubscriptionActive } from '$lib/server/subscription/synced-subscription';

export async function orgHasCloud(db: SupabaseClient, orgId: string): Promise<boolean> {
  const row = await subscriptionStore(db as unknown as Db).ofOrg(orgId);

  return (!!row && cloudSubscriptionActive(row, allCloudPriceIds())) || cloudPlanActive(db as unknown as Db, orgId);
}
