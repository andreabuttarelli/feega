import type { Db } from '$lib/server/db/client';
import { addOnStore } from './addon-store';
import { planLedger } from './ledger-db';
import type { PlanDeps } from './plan-subscription';
import { lazyPlanIndex, planInvoiceSource, planStripe } from './stripe-plans';

export async function planDeps(db: Db): Promise<PlanDeps> {
  const { stripe } = await import('$lib/server/stripe');
  const client = stripe();

  return { store: addOnStore(db), stripe: planStripe(client, lazyPlanIndex(client)), ledger: planLedger() };
}

export async function planInvoices() {
  const { stripe } = await import('$lib/server/stripe');
  const client = stripe();

  return planInvoiceSource(client, lazyPlanIndex(client));
}
