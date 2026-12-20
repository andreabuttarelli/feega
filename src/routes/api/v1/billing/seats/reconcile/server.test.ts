import { beforeEach, describe, expect, it, vi } from 'vitest';

const reconcilePaidCheckouts = vi.fn();

const query = (rows: unknown[]) => {
  const chain: Record<string, unknown> = {};
  ['select', 'in', 'order', 'limit', 'update', 'eq'].forEach((name) => (chain[name] = () => chain));
  chain.then = (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null });

  return chain;
};

vi.mock('$lib/server/cron-auth', () => ({ cronAuthorized: () => true }));
vi.mock('$lib/server/db/client', () => ({ createServiceRoleDb: () => ({ from: () => query([]) }) }));
vi.mock('$lib/server/team/seat-billing', () => ({ RECONCILE_BATCH: 40, SeatSync: { Charged: 'charged', Failed: 'failed' }, syncSeats: vi.fn() }));
vi.mock('$lib/server/team/seat-mail', () => ({ tellOwnerOfSeat: vi.fn() }));
vi.mock('$lib/server/subscription/signals', () => ({ processSignals: async () => ({ sent: 0 }) }));
vi.mock('$lib/server/subscription/signals-db', () => ({ signalEffects: () => ({}), signalStore: () => ({}) }));
vi.mock('$lib/server/ai-credits/paid-checkouts', () => ({ reconcilePaidCheckouts: () => reconcilePaidCheckouts() }));

import { GET } from './+server';

const run = () => {
  const url = new URL('https://feega.test/api/v1/billing/seats/reconcile');

  return (GET as (event: unknown) => Promise<Response>)({ request: new Request(url), url });
};

beforeEach(() => vi.clearAllMocks());

describe('the hourly reconcile', () => {
  it('also grants the credit packs Stripe reports as paid', async () => {
    reconcilePaidCheckouts.mockResolvedValue({ checked: 2, granted: 1 });

    const response = await run();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ credits: { checked: 2, granted: 1 } });
  });

  it('reports a failed credit reconcile as a bad gateway so the cron shows red', async () => {
    reconcilePaidCheckouts.mockResolvedValue({ error: 'stripe down' });

    const response = await run();

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ credits: { error: 'stripe down' } });
  });
});
