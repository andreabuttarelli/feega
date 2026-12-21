import type { SupabaseClient } from '@supabase/supabase-js';
import type { Db } from '$lib/server/db/client';
import { PaidSource, sellingBlockedBy, type Channel, type SourceFacts } from './paid-source';
import { storeFactsOf } from './store-subscription';
import { storeSubscriptionPort } from './store-subscription-db';
import { subscriptionStore } from './store';
import { factsOf } from './synced-subscription';

export async function readSources(db: Db, orgId: string, nowMs: number): Promise<SourceFacts> {
  const [web, store] = await Promise.all([subscriptionStore(db).ofOrg(orgId), storeSubscriptionPort(db as unknown as SupabaseClient).get(orgId)]);

  return {
    [PaidSource.Web]: web ? factsOf(web) : null,
    [PaidSource.Store]: store ? storeFactsOf(store, nowMs) : null
  };
}

export async function sellingBlock(db: Db, orgId: string, channel: Channel, nowMs: number = Date.now()): Promise<PaidSource | null> {
  return sellingBlockedBy(channel, await readSources(db, orgId, nowMs), nowMs);
}
