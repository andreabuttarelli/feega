import { describe, expect, it } from 'vitest';
import { billingMetrics, type BillingRaw, type SubscriptionRaw } from './billing-metrics';

const NOW = new Date('2026-12-05T10:00:00Z');
const RANGE = { preset: '7d', from: '2026-11-29', to: '2026-12-05' } as const;
const unix = (day: string) => Date.parse(`${day}T12:00:00Z`) / 1000;

const sub = (id: string, over: Partial<SubscriptionRaw> = {}): SubscriptionRaw => ({
  id,
  plan: 'Pro',
  monthlyCents: 1000,
  status: 'active',
  createdAt: unix('2026-10-01'),
  trialEnd: null,
  endedAt: null,
  endReason: null,
  ...over
});

const raw = (over: Partial<BillingRaw> = {}): BillingRaw => ({ currency: 'eur', subscriptions: [], paidInvoices: [], failedPayments: [], refunds: [], ...over });

const metrics = (data: BillingRaw) => billingMetrics(data, RANGE, NOW);

describe('MRR', () => {
  it('sums the monthly amount of live subscriptions', () => {
    const result = metrics(raw({ subscriptions: [sub('a'), sub('b', { monthlyCents: 2500 }), sub('c', { status: 'canceled', endedAt: unix('2026-11-01') })] }));

    expect(result.mrrCents).toBe(3500);
    expect(result.activeSubscriptions).toBe(2);
  });

  it('does not count a trial before it ends', () => {
    const result = metrics(raw({ subscriptions: [sub('a', { status: 'trialing', trialEnd: unix('2026-12-10') })] }));

    expect(result.mrrCents).toBe(0);
  });

  it('draws MRR for each day of the range', () => {
    const result = metrics(raw({ subscriptions: [sub('a'), sub('b', { createdAt: unix('2026-12-02') }), sub('c', { endedAt: unix('2026-12-04'), status: 'canceled' })] }));

    expect(result.mrrTrend.map((point) => point.mrrCents)).toEqual([2000, 2000, 2000, 3000, 3000, 2000, 2000]);
  });

  it('groups live subscriptions by plan', () => {
    const result = metrics(raw({ subscriptions: [sub('a'), sub('b'), sub('c', { plan: 'Cloud' })] }));

    expect(result.byPlan).toEqual([
      { plan: 'Pro', subscriptions: 2, mrrCents: 2000 },
      { plan: 'Cloud', subscriptions: 1, mrrCents: 1000 }
    ]);
  });

  it('works out ARPU, and 0 with no subscriptions', () => {
    expect(metrics(raw({ subscriptions: [sub('a'), sub('b', { monthlyCents: 3000 })] })).arpuCents).toBe(2000);
    expect(metrics(raw()).arpuCents).toBe(0);
  });
});

describe('subscription movement', () => {
  it('counts new, cancelled and churned per day, a failed payment being churn', () => {
    const result = metrics(
      raw({
        subscriptions: [
          sub('a', { createdAt: unix('2026-12-01') }),
          sub('b', { status: 'canceled', endedAt: unix('2026-12-01'), endReason: 'requested' }),
          sub('c', { status: 'canceled', endedAt: unix('2026-12-01'), endReason: 'payment_failed' })
        ]
      })
    );
    const day = result.movement.find((point) => point.day === '2026-12-01');

    expect(day).toEqual({ day: '2026-12-01', created: 1, cancelled: 1, churned: 1 });
    expect(result.movement).toHaveLength(7);
  });
});

describe('revenue', () => {
  it('sums paid invoices per day with a cumulative line from before the range', () => {
    const result = metrics(
      raw({
        paidInvoices: [
          { paidAt: unix('2026-11-01'), amountCents: 5000 },
          { paidAt: unix('2026-12-01'), amountCents: 1000 },
          { paidAt: unix('2026-12-01'), amountCents: 500 }
        ]
      })
    );

    expect(result.revenue[0]).toEqual({ day: '2026-11-29', cents: 0, totalCents: 5000 });
    expect(result.revenue.find((point) => point.day === '2026-12-01')).toEqual({ day: '2026-12-01', cents: 1500, totalCents: 6500 });
    expect(result.revenueInRangeCents).toBe(1500);
  });
});

describe('trials', () => {
  it('converts a trial that ended and kept paying', () => {
    const result = metrics(
      raw({
        subscriptions: [
          sub('won', { createdAt: unix('2026-11-01'), trialEnd: unix('2026-11-15') }),
          sub('lost', { createdAt: unix('2026-11-01'), trialEnd: unix('2026-11-15'), status: 'canceled', endedAt: unix('2026-11-14') }),
          sub('running', { createdAt: unix('2026-12-01'), trialEnd: unix('2026-12-15'), status: 'trialing' })
        ]
      })
    );

    expect(result.trials).toEqual({ started: 3, ended: 2, converted: 1, conversionPercent: 50 });
  });

  it('reports 0 conversion when no trial has ended', () => {
    expect(metrics(raw()).trials).toEqual({ started: 0, ended: 0, converted: 0, conversionPercent: 0 });
  });
});

describe('failed payments and refunds', () => {
  it('counts the ones inside the range', () => {
    const result = metrics(
      raw({
        failedPayments: [{ at: unix('2026-12-02'), amountCents: 1000 }, { at: unix('2026-10-02'), amountCents: 1000 }],
        refunds: [{ at: unix('2026-12-03'), amountCents: 400 }]
      })
    );

    expect(result.failed).toEqual({ count: 1, cents: 1000 });
    expect(result.refunded).toEqual({ count: 1, cents: 400 });
  });
});
