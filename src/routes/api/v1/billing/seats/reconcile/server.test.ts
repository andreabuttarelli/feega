import { beforeEach, describe, expect, it, vi } from 'vitest';

const { reconcilePaidCheckouts, closeStaleHolds, reconcilePlanInvoices } = vi.hoisted(() => ({ reconcilePaidCheckouts: vi.fn(), closeStaleHolds: vi.fn(), reconcilePlanInvoices: vi.fn() }));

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
vi.mock('$lib/server/ai-credits/stale-holds', () => ({ closeStaleHolds: () => closeStaleHolds() }));
vi.mock('$lib/server/ai-credits/paid-checkouts', () => ({ reconcilePaidCheckouts: () => reconcilePaidCheckouts() }));
vi.mock('$lib/server/ai-credits/paid-plans', () => ({ reconcilePlanInvoices: () => reconcilePlanInvoices() }));

import { GET } from './+server';

const run = () => {
  const url = new URL('https://feega.test/api/v1/billing/seats/reconcile');

  return (GET as (event: unknown) => Promise<Response>)({ request: new Request(url), url });
};

beforeEach(() => {
  vi.clearAllMocks();
  closeStaleHolds.mockResolvedValue({ settled: 0, released: 0, unbilledMillicredits: 0 });
  reconcilePlanInvoices.mockResolvedValue({ checked: 0, granted: 0, revoked: 0 });
});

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

  it('closes the holds of requests that never settled, and says how many', async () => {
    reconcilePaidCheckouts.mockResolvedValue({ checked: 0, granted: 0 });
    closeStaleHolds.mockResolvedValue({ settled: 2, released: 1, unbilledMillicredits: 7500 });

    const response = await run();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ holds: { settled: 2, released: 1, unbilledMillicredits: 7500 } });
  });

  it('shows red when the holds cannot be closed', async () => {
    reconcilePaidCheckouts.mockResolvedValue({ checked: 0, granted: 0 });
    closeStaleHolds.mockResolvedValue({ error: 'database down' });

    expect((await run()).status).toBe(502);
  });

  it('grants the month of each credits subscription and says how many invoices it saw', async () => {
    reconcilePaidCheckouts.mockResolvedValue({ checked: 0, granted: 0 });
    reconcilePlanInvoices.mockResolvedValue({ checked: 3, granted: 2, revoked: 0 });

    const response = await run();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ plans: { checked: 3, granted: 2, revoked: 0 } });
  });

  it('shows red when the monthly credits cannot be granted', async () => {
    reconcilePaidCheckouts.mockResolvedValue({ checked: 0, granted: 0 });
    reconcilePlanInvoices.mockResolvedValue({ error: 'stripe down' });

    expect((await run()).status).toBe(502);
  });
});
