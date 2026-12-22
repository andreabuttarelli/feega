import type { Ledger } from './ledger';

export type PaidCheckout = { id: string; orgId: string; credits: number };

export type CheckoutSource = {
  paidSince: (epochSeconds: number) => Promise<PaidCheckout[]>;
  byId: (id: string) => Promise<PaidCheckout | null>;
};

type Granter = Pick<Ledger, 'grantCheckout'>;

const LOOKBACK_SECONDS = 7 * 24 * 60 * 60;

export async function reconcileCheckouts(source: CheckoutSource, ledger: Granter, nowSeconds: number): Promise<{ checked: number; granted: number }> {
  const paid = await source.paidSince(nowSeconds - LOOKBACK_SECONDS);
  let granted = 0;

  for (const checkout of paid) {
    if (await ledger.grantCheckout(checkout.orgId, checkout.credits, checkout.id)) {
      granted++;
    }
  }

  return { checked: paid.length, granted };
}

export async function verifyCheckout(source: CheckoutSource, ledger: Granter, { sessionId, orgId }: { sessionId: string; orgId: string }): Promise<boolean> {
  const checkout = await source.byId(sessionId);
  if (!checkout || checkout.orgId !== orgId) {
    return false;
  }

  await ledger.grantCheckout(checkout.orgId, checkout.credits, checkout.id);

  return true;
}
