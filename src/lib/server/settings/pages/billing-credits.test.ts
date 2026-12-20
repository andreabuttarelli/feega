import { describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/subscription/manage', () => ({ overviewOf: async () => null }));
vi.mock('$lib/server/cloud-price-env', async (original) => ({ ...(await original<object>()), sellableCurrencies: () => ['EUR'] }));
vi.mock('$env/dynamic/private', () => ({ env: {} }));

import { load } from './billing';
import { TOP_UPS } from '$lib/credit-ladder';

const dbWith = (rpc: unknown) => {
  const chain: Record<string, unknown> = { rpc };
  ['select', 'eq', 'in'].forEach((name) => (chain[name] = () => chain));
  chain.maybeSingle = async () => ({ data: null, error: null });
  chain.then = (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null });

  return { from: () => chain, rpc };
};

const run = (rpc: unknown) =>
  load({ request: new Request('https://feega.test/api/v1/me/settings/billing'), parent: async () => ({ org: { id: 'org-1', name: 'Acme', slug: 'acme', role: 'owner' } }), locals: { db: async () => dbWith(rpc) } } as never);

describe('billing page credits', () => {
  it('carries the balance and the packs to the Buy credits control', async () => {
    const data = await run(async () => ({ data: 840, error: null }));

    expect(data.credits).toEqual({ balance: 840, packs: TOP_UPS });
  });

  it('leaves the control out when the balance cannot be read', async () => {
    const data = await run(async () => ({ data: null, error: { message: 'down' } }));

    expect(data.credits).toBeNull();
  });
});
