import { describe, expect, it, vi } from 'vitest';
import { stripeBilling, type StripeReader } from './billing-stripe';

const list = <T>(rows: T[]) => ({ autoPagingToArray: async () => rows });

function reader(over: Partial<Record<'subscriptions' | 'invoices' | 'charges' | 'refunds', unknown[]>> = {}) {
  const calls = { subscriptions: vi.fn(), invoices: vi.fn(), charges: vi.fn(), refunds: vi.fn() };
  const client: StripeReader = {
    subscriptions: { list: (params: object) => (calls.subscriptions(params), list(over.subscriptions ?? [])) },
    invoices: { list: (params: object) => (calls.invoices(params), list(over.invoices ?? [])) },
    charges: { list: (params: object) => (calls.charges(params), list(over.charges ?? [])) },
    refunds: { list: (params: object) => (calls.refunds(params), list(over.refunds ?? [])) }
  } as unknown as StripeReader;

  return { client, calls };
}

const price = (over: object = {}) => ({ unit_amount: 1200, currency: 'eur', nickname: 'Pro', lookup_key: null, recurring: { interval: 'month', interval_count: 1 }, ...over });
const subscription = (over: object = {}) => ({
  id: 'sub_1',
  status: 'active',
  created: 1_700_000_000,
  trial_end: null,
  ended_at: null,
  cancellation_details: null,
  items: { data: [{ quantity: 2, price: price() }] },
  ...over
});

describe('stripe billing', () => {
  it('turns a subscription into plan, status and monthly cents, times the seats', async () => {
    const { client } = reader({ subscriptions: [subscription()] });
    const raw = await stripeBilling(client).snapshot();

    expect(raw.currency).toBe('eur');
    expect(raw.subscriptions[0]).toMatchObject({ id: 'sub_1', plan: 'Pro', monthlyCents: 2400, status: 'active', createdAt: 1_700_000_000 });
  });

  it('spreads a yearly price over 12 months', async () => {
    const { client } = reader({ subscriptions: [subscription({ items: { data: [{ quantity: 1, price: price({ unit_amount: 12000, recurring: { interval: 'year', interval_count: 1 } }) }] } })] });

    expect((await stripeBilling(client).snapshot()).subscriptions[0].monthlyCents).toBe(1000);
  });

  it('reads why a subscription ended', async () => {
    const { client } = reader({
      subscriptions: [
        subscription({ id: 'a', status: 'canceled', ended_at: 1_700_100_000, cancellation_details: { reason: 'payment_failed' } }),
        subscription({ id: 'b', status: 'canceled', ended_at: 1_700_100_000, cancellation_details: { reason: 'cancellation_requested' } })
      ]
    });
    const { subscriptions } = await stripeBilling(client).snapshot();

    expect(subscriptions.map((sub) => sub.endReason)).toEqual(['payment_failed', 'requested']);
  });

  it('keeps paid invoices, failed charges and refunds', async () => {
    const { client } = reader({
      invoices: [{ amount_paid: 1200, created: 10, status_transitions: { paid_at: 20 } }],
      charges: [{ status: 'failed', amount: 900, created: 30 }, { status: 'succeeded', amount: 500, created: 31 }],
      refunds: [{ amount: 300, created: 40 }]
    });
    const raw = await stripeBilling(client).snapshot();

    expect(raw.paidInvoices).toEqual([{ paidAt: 20, amountCents: 1200 }]);
    expect(raw.failedPayments).toEqual([{ at: 30, amountCents: 900 }]);
    expect(raw.refunds).toEqual([{ at: 40, amountCents: 300 }]);
  });

  it('asks Stripe once for a few minutes', async () => {
    const { client, calls } = reader();
    const billing = stripeBilling(client);

    await billing.snapshot();
    await billing.snapshot();

    expect(calls.subscriptions).toHaveBeenCalledTimes(1);
  });

  it('only reads: lists paid invoices and never writes', async () => {
    const { client, calls } = reader();
    await stripeBilling(client).snapshot();

    expect(calls.invoices).toHaveBeenCalledWith(expect.objectContaining({ status: 'paid' }));
    expect(Object.keys(client.subscriptions)).toEqual(['list']);
  });
});
