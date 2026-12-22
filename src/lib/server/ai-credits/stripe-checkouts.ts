import type Stripe from 'stripe';
import { topUpFor } from '$lib/credit-ladder';
import type { CheckoutSource, PaidCheckout } from './checkout-credits';

export type StripeCheckouts = Pick<Stripe, 'checkout'>;

const APP_TAG = 'feega';
const PAGE_SIZE = 100;

const packOf = (session: Stripe.Checkout.Session): PaidCheckout | null => {
  const { app, org_id: orgId, credits } = session.metadata ?? {};
  if (session.mode !== 'payment' || session.payment_status !== 'paid' || app !== APP_TAG || !orgId) {
    return null;
  }

  const pack = topUpFor(Number(credits));

  return pack ? { id: session.id, orgId, credits: pack.credits } : null;
};

export const checkoutSource = (stripe: StripeCheckouts): CheckoutSource => ({
  paidSince: async (epochSeconds) => {
    const paid: PaidCheckout[] = [];
    for await (const session of stripe.checkout.sessions.list({ created: { gte: epochSeconds }, limit: PAGE_SIZE })) {
      const pack = packOf(session);
      if (pack) {
        paid.push(pack);
      }
    }

    return paid;
  },
  byId: async (id) => packOf(await stripe.checkout.sessions.retrieve(id))
});
