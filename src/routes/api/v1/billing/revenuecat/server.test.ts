import { beforeEach, describe, expect, it, vi } from 'vitest';

const SECRET = 'rc-test-secret';
const ORG = '0b1f6a52-7c1e-4b0e-9d58-3b0a8d9c1e11';
const SMALL = 'app.feega.mobile.credits.s.monthly';

const env: Record<string, string | undefined> = { REVENUECAT_WEBHOOK_SECRET: SECRET };
vi.mock('$env/dynamic/private', () => ({ env }));

vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: () => ({}) }));

const grants: unknown[] = [];
vi.mock('$lib/server/subscription/store-credits-db', () => ({
  storeCreditsPort: () => ({
    grant: async (grant: unknown) => {
      grants.push(grant);

      return 'saved';
    },
    sandboxCredits: async () => 0,
    revoke: async () => 0
  })
}));

const { POST } = await import('./+server');

const purchase = { api_version: '1.0', event: { id: 'evt-1', type: 'INITIAL_PURCHASE', app_user_id: ORG, event_timestamp_ms: 1, store: 'APP_STORE', product_id: SMALL, transaction_id: 'tx-1', expiration_at_ms: 9_999_999_999_999, entitlement_ids: ['credits'] } };

const call = (body: unknown, authorization?: string) =>
  (POST as (e: unknown) => Promise<Response>)({
    request: new Request('https://feega.test/api/v1/billing/revenuecat', { method: 'POST', body: JSON.stringify(body), headers: authorization ? { authorization } : {} })
  });

describe('POST /api/v1/billing/revenuecat', () => {
  beforeEach(() => {
    grants.length = 0;
    env.REVENUECAT_WEBHOOK_SECRET = SECRET;
  });

  it('refuses a request without the secret and grants nothing', async () => {
    const res = await call(purchase);

    expect(res.status).toBe(401);
    expect(grants).toHaveLength(0);
  });

  it('refuses everything while no secret is configured, never opens up', async () => {
    env.REVENUECAT_WEBHOOK_SECRET = undefined;

    expect((await call(purchase, 'Bearer ')).status).toBe(401);
  });

  it('grants the credits of a purchase sent with the right secret', async () => {
    const res = await call(purchase, `Bearer ${SECRET}`);

    expect(res.status).toBe(200);
    expect(grants).toMatchObject([{ orgId: ORG, credits: 1300, transactionId: 'tx-1', periodEnd: new Date(9_999_999_999_999) }]);
  });

  it('answers 400 to a body that is not a RevenueCat event', async () => {
    expect((await call({ nope: 1 }, `Bearer ${SECRET}`)).status).toBe(400);
  });

  it('grants a sandbox purchase only to an org named in CREDITS_SANDBOX_ORG_IDS', async () => {
    const sandbox = { event: { ...purchase.event, environment: 'SANDBOX' } };
    await call(sandbox, `Bearer ${SECRET}`);
    expect(grants).toHaveLength(0);

    env.CREDITS_SANDBOX_ORG_IDS = ` ${ORG} `;
    await call(sandbox, `Bearer ${SECRET}`);
    env.CREDITS_SANDBOX_ORG_IDS = undefined;

    expect(grants).toHaveLength(1);
  });
});
