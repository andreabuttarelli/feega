import { AddOnKind } from '$lib/credit-plans';
import type { Db } from '$lib/server/db/client';
import { addOnStore } from './addon-store';
import { planLedger } from './ledger-db';
import { planInvoices } from './plan-deps';
import { settleInvoices, type Settled } from './plan-invoices';

export type PlansReconcile = Settled | { error: string };

export async function reconcilePlanInvoices(db: Db): Promise<PlansReconcile> {
  try {
    const subscriptions = await addOnStore(db).all(AddOnKind.AiCredits);

    return await settleInvoices(await planInvoices(), planLedger(), subscriptions.map((subscription) => subscription.id), new Date());
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'plan reconcile failed' };
  }
}
