import { describe, expect, it } from 'vitest';
import { applyStoreEvent, GrantResult, STORE_PLAN_CREDITS, StoreOutcome, type StoreCreditsPort } from './store-credits';

const ORG = '0b1f6a52-7c1e-4b0e-9d58-3b0a8d9c1e11';
const FAR = 9_999_999_999_999;

function ports(revoked = 0) {
  const seen = new Set<string>();
  const grants: { orgId: string; credits: number; transactionId: string }[] = [];
  const revokes: string[] = [];
  const port: StoreCreditsPort = {
    grant: async (grant) => {
      if (seen.has(grant.transactionId)) {
        return GrantResult.AlreadySaved;
      }

      seen.add(grant.transactionId);
      grants.push(grant);

      return GrantResult.Saved;
    },
    revoke: async (transactionId) => {
      revokes.push(transactionId);

      return revoked;
    }
  };

  return { port, grants, revokes };
}

const event = (over: Record<string, unknown>) => ({ event: { type: 'RENEWAL', app_user_id: ORG, store: 'APP_STORE', product_id: 'app.feega.mobile.credits.m.monthly', transaction_id: 'tx-1', expiration_at_ms: FAR, ...over } });

describe('applyStoreEvent', () => {
  it('grants the credits of each plan', async () => {
    for (const [product, credits] of Object.entries(STORE_PLAN_CREDITS)) {
      const { port, grants } = ports();
      await applyStoreEvent(port, event({ product_id: product }));

      expect(grants).toMatchObject([{ orgId: ORG, credits }]);
    }
  });

  it('a product change grants nothing: the renewal that follows carries the grant', async () => {
    const { port, grants } = ports();

    expect(await applyStoreEvent(port, event({ type: 'PRODUCT_CHANGE', new_product_id: 'app.feega.mobile.credits.l.monthly' }))).toBe(StoreOutcome.Ignored);
    expect(grants).toHaveLength(0);
  });

  it('tells the ledger when the purchase happened, so an early renewal is an upgrade', async () => {
    const { port, grants } = ports();
    await applyStoreEvent(port, event({ purchased_at_ms: 1_700_000_000_000 }));

    expect(grants[0]).toMatchObject({ purchasedAt: new Date(1_700_000_000_000) });
  });

  it('a renewal event delivered twice grants once', async () => {
    const { port, grants } = ports();

    expect(await applyStoreEvent(port, event({}))).toBe(StoreOutcome.Granted);
    expect(await applyStoreEvent(port, event({}))).toBe(StoreOutcome.Duplicate);
    expect(grants).toHaveLength(1);
  });

  it('a refund takes the credits back', async () => {
    const { port, revokes } = ports(650);

    expect(await applyStoreEvent(port, event({ type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT' }))).toBe(StoreOutcome.Revoked);
    expect(revokes).toEqual(['tx-1']);
  });

  it('an ordinary cancellation grants and revokes nothing', async () => {
    const { port, grants, revokes } = ports();

    expect(await applyStoreEvent(port, event({ type: 'CANCELLATION', cancel_reason: 'UNSUBSCRIBE' }))).toBe(StoreOutcome.Ignored);
    expect(grants).toHaveLength(0);
    expect(revokes).toHaveLength(0);
  });

  it('ignores web purchases, unknown products and plans already over', async () => {
    const { port, grants } = ports();

    await applyStoreEvent(port, event({ store: 'STRIPE' }));
    await applyStoreEvent(port, event({ product_id: 'other' }));
    await applyStoreEvent(port, event({ expiration_at_ms: 1 }));

    expect(grants).toHaveLength(0);
  });
});
