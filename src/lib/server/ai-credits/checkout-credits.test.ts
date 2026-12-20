import { describe, expect, it, vi } from 'vitest';
import { reconcileCheckouts, verifyCheckout, type CheckoutSource } from './checkout-credits';
import { checkoutSource, type StripeCheckouts } from './stripe-checkouts';
import { TOP_UPS } from '$lib/credit-ladder';

const NOW = 1_800_000_000;
const WEEK = 7 * 24 * 3600;
const PACK = TOP_UPS[0];

const grants = () => {
  const done = new Set<string>();
  const grantCheckout = vi.fn(async (_org: string, _credits: number, checkout: string) => {
    if (done.has(checkout)) {
      return false;
    }
    done.add(checkout);

    return true;
  });

  return { grantCheckout };
};

const source = (paid: { id: string; orgId: string; credits: number }[]): CheckoutSource => ({
  paidSince: vi.fn(async () => paid),
  byId: vi.fn(async (id) => paid.find((one) => one.id === id) ?? null)
});

describe('reconcile paid checkouts', () => {
  it('looks back a week and grants each paid pack to its org', async () => {
    const stripe = source([{ id: 'cs_1', orgId: 'org-1', credits: PACK.credits }]);
    const ledger = grants();

    const outcome = await reconcileCheckouts(stripe, ledger, NOW);

    expect(stripe.paidSince).toHaveBeenCalledWith(NOW - WEEK);
    expect(ledger.grantCheckout).toHaveBeenCalledWith('org-1', PACK.credits, 'cs_1');
    expect(outcome).toEqual({ checked: 1, granted: 1 });
  });

  it('grants nothing the second time the same session comes round', async () => {
    const stripe = source([{ id: 'cs_1', orgId: 'org-1', credits: PACK.credits }]);
    const ledger = grants();

    await reconcileCheckouts(stripe, ledger, NOW);
    const again = await reconcileCheckouts(stripe, ledger, NOW);

    expect(again).toEqual({ checked: 1, granted: 0 });
  });
});

describe('verify a checkout on the success return', () => {
  it('grants a paid pack of the caller org and says it is paid', async () => {
    const ledger = grants();

    const paid = await verifyCheckout(source([{ id: 'cs_1', orgId: 'org-1', credits: PACK.credits }]), ledger, { sessionId: 'cs_1', orgId: 'org-1' });

    expect(paid).toBe(true);
    expect(ledger.grantCheckout).toHaveBeenCalledWith('org-1', PACK.credits, 'cs_1');
  });

  it('refuses a session that belongs to another org', async () => {
    const ledger = grants();

    const paid = await verifyCheckout(source([{ id: 'cs_1', orgId: 'org-2', credits: PACK.credits }]), ledger, { sessionId: 'cs_1', orgId: 'org-1' });

    expect(paid).toBe(false);
    expect(ledger.grantCheckout).not.toHaveBeenCalled();
  });

  it('says not paid for a session that is unknown or unpaid', async () => {
    const ledger = grants();

    expect(await verifyCheckout(source([]), ledger, { sessionId: 'cs_none', orgId: 'org-1' })).toBe(false);
    expect(ledger.grantCheckout).not.toHaveBeenCalled();
  });
});

describe('the Stripe checkout source', () => {
  const session = (over: Record<string, unknown> = {}) => ({
    id: 'cs_1',
    mode: 'payment',
    payment_status: 'paid',
    metadata: { app: 'feega', org_id: 'org-1', credits: String(PACK.credits) },
    ...over
  });

  const stripeWith = (sessions: unknown[]): StripeCheckouts => ({
    checkout: {
      sessions: {
        list: vi.fn(() => (async function* () { yield* sessions; })()),
        retrieve: vi.fn(async (id: string) => sessions.find((one) => (one as { id: string }).id === id))
      }
    }
  }) as unknown as StripeCheckouts;

  it('keeps only paid Feega credit packs', async () => {
    const stripe = stripeWith([
      session(),
      session({ id: 'cs_unpaid', payment_status: 'unpaid' }),
      session({ id: 'cs_sub', mode: 'subscription' }),
      session({ id: 'cs_other_app', metadata: { app: 'other', org_id: 'org-1', credits: String(PACK.credits) } }),
      session({ id: 'cs_odd_pack', metadata: { app: 'feega', org_id: 'org-1', credits: '7' } })
    ]);

    expect(await checkoutSource(stripe).paidSince(NOW - WEEK)).toEqual([{ id: 'cs_1', orgId: 'org-1', credits: PACK.credits }]);
    expect(stripe.checkout.sessions.list).toHaveBeenCalledWith({ created: { gte: NOW - WEEK }, limit: 100 });
  });

  it('reads one session by id and says null for one that is not a paid pack', async () => {
    const stripe = stripeWith([session(), session({ id: 'cs_unpaid', payment_status: 'unpaid' })]);

    expect(await checkoutSource(stripe).byId('cs_1')).toEqual({ id: 'cs_1', orgId: 'org-1', credits: PACK.credits });
    expect(await checkoutSource(stripe).byId('cs_unpaid')).toBeNull();
  });
});
