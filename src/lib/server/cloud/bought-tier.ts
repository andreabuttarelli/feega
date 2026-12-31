import type { SupabaseClient } from '@supabase/supabase-js';
import { AddOnKind, ENTITLEMENT_OF_PRICE, STORE_PLAN_PRICE, planForLookupKey, type Entitlement } from '$lib/credit-plans';
import { addOnStore } from '$lib/server/ai-credits/addon-store';
import { STORE_GRANT_REF_PREFIX } from '$lib/server/ai-credits/store-plan';
import type { Db } from '$lib/server/db/client';
import { STORE_PLAN_CREDITS } from '$lib/server/subscription/store-credits';

export type Bought = { webLookupKey: string | null; webLive: boolean; storeCredits: number[] };

const LIVE_STATUSES: ReadonlySet<string> = new Set(['active', 'trialing']);

const PRICE_OF_STORE_CREDITS = new Map(Object.entries(STORE_PLAN_CREDITS).map(([product, credits]) => [credits, STORE_PLAN_PRICE[product]]));

export function tierOf({ webLookupKey, webLive, storeCredits }: Bought): Entitlement | null {
  const prices = [
    ...(webLive && webLookupKey ? [planForLookupKey(webLookupKey)?.price] : []),
    ...storeCredits.map((credits) => PRICE_OF_STORE_CREDITS.get(credits))
  ].filter((price): price is number => price !== undefined);

  const best = Math.max(0, ...prices);

  return ENTITLEMENT_OF_PRICE[best] ?? null;
}

async function storeCreditsOf(db: SupabaseClient, orgId: string): Promise<number[]> {
  const { data, error } = await db.from('credit_ledger').select('amount').eq('org_id', orgId).eq('kind', 'grant').eq('source', 'monthly_credits').like('stripe_invoice_id', `${STORE_GRANT_REF_PREFIX}%`).gt('expires_at', new Date().toISOString());

  if (error) {
    throw new Error(`store credits unreadable for ${orgId}: ${error.message}`);
  }

  return ((data ?? []) as { amount: number }[]).map((row) => row.amount);
}

export async function boughtTierOf(db: SupabaseClient, orgId: string): Promise<Entitlement | null> {
  const row = await addOnStore(db as unknown as Db).ofOrg(orgId, AddOnKind.AiCredits);

  return tierOf({ webLookupKey: row?.price_lookup_key ?? null, webLive: Boolean(row && LIVE_STATUSES.has(row.status)), storeCredits: await storeCreditsOf(db, orgId) });
}
