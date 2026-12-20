import { beforeEach, describe, expect, it, vi } from 'vitest';

const SECRET = 'rc-test-secret';
const ORG = '0b1f6a52-7c1e-4b0e-9d58-3b0a8d9c1e11';

const env: Record<string, string | undefined> = { REVENUECAT_WEBHOOK_SECRET: SECRET };
vi.mock('$env/dynamic/private', () => ({ env }));

vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: () => ({}) }));

const rows = new Map<string, unknown>();
vi.mock('$lib/server/subscription/store-subscription-db', () => ({
  storeSubscriptionPort: () => ({
    get: async (orgId: string) => rows.get(orgId) ?? null,
    put: async (row: { org_id: string }) => {
      rows.set(row.org_id, row);

      return 'saved';
    },
    remove: async (orgId: string) => void rows.delete(orgId)
  })
}));

const { POST } = await import('./+server');

const purchase = { api_version: '1.0', event: { id: 'evt-1', type: 'INITIAL_PURCHASE', app_user_id: ORG, event_timestamp_ms: 1, store: 'APP_STORE', product_id: 'p', original_transaction_id: 't', expiration_at_ms: 9_999_999_999_999, entitlement_ids: ['pro'] } };

const call = (body: unknown, authorization?: string) =>
  (POST as (e: unknown) => Promise<Response>)({
    request: new Request('https://feega.test/api/v1/billing/revenuecat', { method: 'POST', body: JSON.stringify(body), headers: authorization ? { authorization } : {} })
  });

describe('POST /api/v1/billing/revenuecat', () => {
  beforeEach(() => {
    rows.clear();
    env.REVENUECAT_WEBHOOK_SECRET = SECRET;
  });

  it('refuses a request without the secret and writes nothing', async () => {
    const res = await call(purchase);

    expect(res.status).toBe(401);
    expect(rows.size).toBe(0);
  });

  it('refuses a wrong secret', async () => {
    expect((await call(purchase, 'Bearer nope')).status).toBe(401);
  });

  it('refuses everything while no secret is configured, never opens up', async () => {
    env.REVENUECAT_WEBHOOK_SECRET = undefined;

    expect((await call(purchase, 'Bearer ')).status).toBe(401);
  });

  it('records a purchase sent with the right secret', async () => {
    const res = await call(purchase, `Bearer ${SECRET}`);

    expect(res.status).toBe(200);
    expect(rows.get(ORG)).toMatchObject({ org_id: ORG });
  });

  it('answers 400 to a body that is not a RevenueCat event', async () => {
    expect((await call({ nope: 1 }, `Bearer ${SECRET}`)).status).toBe(400);
  });
});
