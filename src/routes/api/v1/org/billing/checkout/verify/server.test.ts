import { beforeEach, describe, expect, it, vi } from 'vitest';

const retrieve = vi.fn();
const grantCheckout = vi.fn();

vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn() }));
vi.mock('$lib/server/ai-credits/ledger-db', () => ({ creditLedger: () => ({ grantCheckout }) }));
vi.mock('$lib/server/stripe', () => ({ stripe: () => ({ checkout: { sessions: { retrieve } } }) }));

import { POST } from './+server';
import { openOrg } from '$lib/server/cli-auth';
import { TOP_UPS } from '$lib/credit-ladder';

const PACK = TOP_UPS[1];

const paidSession = (orgId = 'org-1') => ({ id: 'cs_test_1', mode: 'payment', payment_status: 'paid', metadata: { app: 'feega', org_id: orgId, credits: String(PACK.credits) } });

const call = (body: unknown) => {
  const url = new URL('https://feega.test/api/v1/org/billing/checkout/verify');

  return (POST as (event: unknown) => Promise<Response>)({ request: new Request(url, { method: 'POST', headers: { authorization: 'Bearer good' }, body: JSON.stringify(body) }), url });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(openOrg).mockResolvedValue({ call: { supabase: {}, user: { id: 'user-1' }, orgId: 'org-1', apiKey: undefined } } as never);
});

describe('POST /api/v1/org/billing/checkout/verify', () => {
  it('grants the pack of a paid session and says so', async () => {
    retrieve.mockResolvedValue(paidSession());

    const response = await call({ session_id: 'cs_test_1' });

    expect(await response.json()).toEqual({ paid: true });
    expect(retrieve).toHaveBeenCalledWith('cs_test_1');
    expect(grantCheckout).toHaveBeenCalledWith('org-1', PACK.credits, 'cs_test_1');
  });

  it('grants nothing for a session of another org', async () => {
    retrieve.mockResolvedValue(paidSession('org-2'));

    expect(await (await call({ session_id: 'cs_test_1' })).json()).toEqual({ paid: false });
    expect(grantCheckout).not.toHaveBeenCalled();
  });

  it('rejects a body without a Checkout Session id', async () => {
    expect((await call({ session_id: 'pi_123' })).status).toBe(400);
    expect(retrieve).not.toHaveBeenCalled();
  });
});
