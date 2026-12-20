import { creditLedger } from './ledger-db';
import { reconcileCheckouts } from './checkout-credits';
import { checkoutSource } from './stripe-checkouts';

const MS_PER_SECOND = 1000;

export type CreditsReconcile = { checked: number; granted: number } | { error: string };

export async function reconcilePaidCheckouts(): Promise<CreditsReconcile> {
  try {
    const { stripe } = await import('$lib/server/stripe');

    return await reconcileCheckouts(checkoutSource(stripe()), creditLedger(), Math.floor(Date.now() / MS_PER_SECOND));
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'credit reconcile failed' };
  }
}
