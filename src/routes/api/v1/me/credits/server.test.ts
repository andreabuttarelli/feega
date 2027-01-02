import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const ofOrg = vi.fn();
const soldEdits = vi.hoisted(() => vi.fn());
const standouts = vi.hoisted(() => vi.fn(async () => ({ popular: ['openai/gpt-6.2-sol'], fresh: [] as string[] })));

const privateEnv = vi.hoisted(() => ({}) as Record<string, string>);

vi.mock('$env/dynamic/private', () => ({ env: privateEnv }));
vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn() }));
vi.mock('$lib/server/app-url', () => ({ appOrigin: () => 'https://feega.test' }));
vi.mock('$lib/server/ai-credits/proxy-env', () => ({ soldEdits, standouts }));
vi.mock('$lib/server/ai-credits/addon-store', () => ({ addOnStore: () => ({ ofOrg }) }));

import { GET } from './+server';
import { openOrg } from '$lib/server/cli-auth';
import { CreditCurrency } from '$lib/credit-ladder';

const call = () => {
  const url = new URL('https://feega.test/api/v1/me/credits');

  return (GET as (event: unknown) => Promise<Response>)({ request: new Request(url, { headers: { authorization: 'Bearer good' } }), url });
};

beforeEach(() => {
  vi.clearAllMocks();
  Object.keys(privateEnv).forEach((key) => delete privateEnv[key]);
  vi.mocked(openOrg).mockResolvedValue({ call: { supabase: { rpc }, user: { id: 'user-1' }, orgId: 'org-1', apiKey: undefined } } as never);
  ofOrg.mockResolvedValue(null);
  soldEdits.mockResolvedValue(null);
});

const buckets = (monthly: number, extra: number, endsAt: string | null = null, total = 0) => ({ data: [{ monthly, extra, monthly_ends_at: endsAt, monthly_total: total }], error: null });

describe('GET /api/v1/me/credits, when machines wait for the credits', () => {
  const withMachines = (rows: unknown[]) => {
    const chain: Record<string, unknown> = {};
    for (const name of ['select', 'eq', 'is', 'not']) {
      chain[name] = () => chain;
    }
    chain.then = (resolve: (value: unknown) => void) => resolve({ data: rows, error: null });
    vi.mocked(openOrg).mockResolvedValue({ call: { supabase: { rpc, from: () => chain }, user: { id: 'user-1' }, orgId: 'org-1', apiKey: undefined } } as never);
  };

  it('says until when they stay on, so the editor can tell the person', async () => {
    rpc.mockResolvedValue(buckets(0, 0));
    withMachines([{ credits_out_at: '2026-12-23T14:30:00.000Z' }]);

    expect((await (await call()).json()).machinesStopAt).toBe('2026-12-23T15:30:00.000Z');
  });

  it('says nothing about it when none waits', async () => {
    rpc.mockResolvedValue(buckets(0, 100));
    withMachines([]);

    expect('machinesStopAt' in (await (await call()).json())).toBe(false);
  });
});

describe('GET /api/v1/me/credits', () => {
  it('returns the balance of the caller org with the packs and the buy page', async () => {
    rpc.mockResolvedValue(buckets(0, 420));

    const response = await call();

    expect(rpc).toHaveBeenCalledWith('org_credit_buckets', { _org_id: 'org-1' });
    expect(await response.json()).toEqual({
      balance: 420,
      monthly: 0,
      plan: false,
      packs: [],
      currency: 'eur',
      buyUrl: 'https://feega.test/app/settings/billing#ai-credits-plan',
      planUrl: 'https://feega.test/app/settings/billing#ai-credits-plan',
      enabled: false
    });
  });

  it('adds the month to the balance and says the team has a plan', async () => {
    rpc.mockResolvedValue(buckets(800, 440, '2027-01-23T12:00:00.000Z'));
    ofOrg.mockResolvedValue({ id: 'sub_credits', status: 'active', customer_id: 'cus_1', price_lookup_key: 'feega_credits_20_eur' });

    expect(await (await call()).json()).toMatchObject({ balance: 1240, monthly: 800, plan: true });
  });

  it('says what the month started with and when it renews', async () => {
    rpc.mockResolvedValue(buckets(800, 440, '2027-01-23T12:00:00.000Z', 1000));

    expect(await (await call()).json()).toMatchObject({ monthly: 800, monthlyTotal: 1000, renewsAt: '2027-01-23T12:00:00.000Z' });
  });

  it('says nothing of a month when there is none', async () => {
    rpc.mockResolvedValue(buckets(0, 440));

    const body = await (await call()).json();

    expect('monthlyTotal' in body || 'renewsAt' in body).toBe(false);
  });

  it('reads the currency of a team with a dollar plan', async () => {
    rpc.mockResolvedValue(buckets(800, 440, '2027-01-23T12:00:00.000Z'));
    ofOrg.mockResolvedValue({ id: 'sub_credits', status: 'active', customer_id: 'cus_1', price_lookup_key: 'feega_credits_20_usd', currency: 'usd' });

    expect(await (await call()).json()).toMatchObject({ currency: 'usd', packs: [] });
  });

  it('says Feega models are on when the switch and the key are set', async () => {
    Object.assign(privateEnv, { FEEGA_AI_ENABLED: '1', FEEGA_AI_UPSTREAM_KEY: 'sk-test' });
    rpc.mockResolvedValue(buckets(0, 1));

    expect(await (await call()).json()).toMatchObject({ enabled: true });
  });

  it('tells what an edit costs per model when more than Claude is sold', async () => {
    rpc.mockResolvedValue(buckets(0, 1));
    soldEdits.mockResolvedValue({ 'openai/gpt-6.2-sol': 5 });

    expect(await (await call()).json()).toMatchObject({ edits: { 'openai/gpt-6.2-sol': 5 }, popular: ['openai/gpt-6.2-sol'], fresh: [] });
  });

  it('says nothing of it when only Claude is sold', async () => {
    rpc.mockResolvedValue(buckets(0, 1));

    expect('edits' in (await (await call()).json())).toBe(false);
  });

  it('turns away a caller without a valid token', async () => {
    vi.mocked(openOrg).mockResolvedValue({ error: Response.json({ error: 'Invalid or expired token' }, { status: 401 }) } as never);

    expect((await call()).status).toBe(401);
  });
});
