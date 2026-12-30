import type { Db } from '$lib/server/db/client';
import { AddOnKind } from '$lib/credit-plans';
import { grantsPaid } from '$lib/server/subscription/entitlements';
import { addOnStore } from './addon-store';
import { storePlanActive } from './store-plan';

export async function cloudPlanActive(db: Db, orgId: string, nowMs: number = Date.now()): Promise<boolean> {
  const web = await addOnStore(db).ofOrg(orgId, AddOnKind.AiCredits);
  if (web && grantsPaid({ status: web.status, paymentFailedAt: web.payment_failed_at }, nowMs)) {
    return true;
  }

  return storePlanActive(db, orgId);
}
