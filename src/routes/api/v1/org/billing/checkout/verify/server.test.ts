import { beforeEach, describe, expect, it, vi } from 'vitest';

const retrieve = vi.fn();
const grantCheckout = vi.fn();
const grantMonthly = vi.fn();
const ofCheckout = vi.fn();

vi.mock('$lib/server/cli-auth', () => ({ openOrg: vi.fn() }));
vi.mock('$lib/server/ai-credits/ledger-db', () => ({ creditLedger: () => ({ grantCheckout }), planLedger: () => ({ grantMonthly }) }));
vi.mock('$lib/server/ai-credits/plan-deps', () => ({ planInvoices: async () => ({ ofCheckout }) }));
vi.mock('$lib/server/stripe', () => ({ stripe: () => ({ checkout: { sessions: { retrieve } } }) }));

import { POST } from './+server';
import { openOrg } from '$lib/server/cli-auth';
import { TOP_UPS } from '$lib/credit-ladder';
import { AddOnKind, plansOf, type CreditPlan } from '$lib/credit-plans';
import { InvoiceReason } from '$lib/server/ai-credits/plan-invoices';

const [SMALL] = plansOf(AddOnKind.AiCredits) as readonly CreditPlan[];
const PERIOD_END = new Date('2027-01-23T12:00:00Z');
const planInvoice = { id: 'in_1', orgId: 'org-1', plan: SMALL, currency: 'eur', reason: InvoiceReason.Create, paid: true, amountPaid: 2440, totalExcludingTax: 2000, prorationNet: 0, periodEnd: PERIOD_END };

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

  it('grants the first month of a credits subscription the customer just came back from', async () => {
    retrieve.mockResolvedValue({ id: 'cs_test_2', mode: 'subscription', payment_status: 'paid', metadata: { app: 'feega', org_id: 'org-1', feega_kind: 'ai_credits' } });
    ofCheckout.mockResolvedValue({ orgId: 'org-1', invoice: planInvoice });

    expect(await (await call({ session_id: 'cs_test_2' })).json()).toEqual({ paid: true });
    expect(grantMonthly).toHaveBeenCalledWith('org-1', SMALL.credits, 'in_1', PERIOD_END);
    expect(grantCheckout).not.toHaveBeenCalled();
  });

  it('grants no month for the credits checkout of another team', async () => {
    retrieve.mockResolvedValue({ id: 'cs_test_2', mode: 'subscription', payment_status: 'paid', metadata: {} });
    ofCheckout.mockResolvedValue({ orgId: 'org-2', invoice: planInvoice });

    expect(await (await call({ session_id: 'cs_test_2' })).json()).toEqual({ paid: false });
    expect(grantMonthly).not.toHaveBeenCalled();
  });
});
