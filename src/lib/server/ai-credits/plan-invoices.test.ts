import { CreditCurrency } from '$lib/credit-ladder';
import { describe, expect, it, vi } from 'vitest';
import { AddOnKind, plansOf, type CreditPlan } from '$lib/credit-plans';
import { InvoiceReason, grantOf, settleInvoices, verifyPlanCheckout, type PlanInvoice, type PlanInvoiceSource } from './plan-invoices';
import type { PlanLedger } from './plan-ledger';

const [SMALL, MIDDLE] = plansOf(AddOnKind.AiCredits) as readonly CreditPlan[];
const NOW = new Date('2026-12-23T12:00:00Z');
const PERIOD_END = new Date('2027-01-23T12:00:00Z');
const PAST_END = new Date('2026-12-01T00:00:00Z');

const invoice = (over: Partial<PlanInvoice> = {}): PlanInvoice => ({
  id: 'in_1',
  orgId: 'org-1',
  plan: SMALL,
  currency: CreditCurrency.Eur,
  reason: InvoiceReason.Cycle,
  paid: true,
  amountPaid: 2440,
  totalExcludingTax: 2000,
  prorationNet: 0,
  periodEnd: PERIOD_END,
  ...over
});

const ledgerOf = () => {
  const granted = new Set<string>();
  const grantMonthly = vi.fn(async (_org: string, _credits: number, invoiceId: string, periodEnd: Date) => {
    if (granted.has(invoiceId) || periodEnd <= NOW) {
      return false;
    }
    granted.add(invoiceId);

    return true;
  });
  const revokeMonthly = vi.fn(async () => 0);

  return { grantMonthly, revokeMonthly, buckets: vi.fn() } satisfies PlanLedger;
};

const sourceOf = (invoices: PlanInvoice[], refund = { refunded: 0, paid: 2440 }): PlanInvoiceSource => ({
  recent: vi.fn(async () => invoices),
  refund: vi.fn(async () => refund),
  ofCheckout: vi.fn(async (id: string) => (id === 'cs_1' ? { orgId: 'org-1', invoice: invoices[0] ?? null } : null))
});

describe('what a paid invoice grants', () => {
  it('grants the month of the plan on the first invoice and on each renewal', () => {
    expect(grantOf(invoice({ reason: InvoiceReason.Create }))).toEqual({ orgId: 'org-1', invoiceId: 'in_1', credits: SMALL.credits, periodEnd: PERIOD_END });
    expect(grantOf(invoice({ reason: InvoiceReason.Cycle, plan: MIDDLE }))?.credits).toBe(MIDDLE.credits);
  });

  it('grants nothing for an invoice that is not paid', () => {
    expect(grantOf(invoice({ paid: false }))).toBeNull();
  });

  it('grants nothing for a paid invoice of nothing, such as a full coupon', () => {
    expect(grantOf(invoice({ amountPaid: 0, totalExcludingTax: 0 }))).toBeNull();
  });

  it('grants a dollar plan 90 credits per dollar, and a dollar upgrade by the same rate', () => {
    expect(grantOf(invoice({ currency: CreditCurrency.Usd, reason: InvoiceReason.Create }))?.credits).toBe(SMALL.creditsIn[CreditCurrency.Usd]);
    expect(SMALL.creditsIn[CreditCurrency.Usd]).toBe(1800);
    expect(grantOf(invoice({ currency: CreditCurrency.Usd, reason: InvoiceReason.Update, plan: MIDDLE, prorationNet: 1200, totalExcludingTax: 1200 }))?.credits).toBe(1080);
  });

  it('grants an upgrade only the difference that was charged now', () => {
    const upgrade = invoice({ reason: InvoiceReason.Update, plan: MIDDLE, prorationNet: 1200, totalExcludingTax: 1200 });

    expect(grantOf(upgrade)?.credits).toBe(1200);
  });

  it('grants an upgrade no more than was paid after a discount', () => {
    const upgrade = invoice({ reason: InvoiceReason.Update, plan: MIDDLE, prorationNet: 1200, totalExcludingTax: 600 });

    expect(grantOf(upgrade)?.credits).toBe(600);
  });

  it('grants nothing when a change leaves the balance in the customer favour', () => {
    expect(grantOf(invoice({ reason: InvoiceReason.Update, prorationNet: -400, totalExcludingTax: 0 }))).toBeNull();
  });

  it('ignores invoices that are none of those', () => {
    expect(grantOf(invoice({ reason: InvoiceReason.Other }))).toBeNull();
  });
});

describe('settling the invoices of the credits subscriptions', () => {
  it('grants each paid invoice once however many times the hour comes round', async () => {
    const ledger = ledgerOf();
    const source = sourceOf([invoice()]);

    const first = await settleInvoices(source, ledger, ['sub_1'], NOW);
    const second = await settleInvoices(source, ledger, ['sub_1'], NOW);

    expect(first).toMatchObject({ checked: 1, granted: 1 });
    expect(second).toMatchObject({ checked: 1, granted: 0 });
  });

  it('grants the same invoice once when the checkout return and the hour both see it', async () => {
    const ledger = ledgerOf();
    const source = sourceOf([invoice()]);

    expect(await verifyPlanCheckout(source, ledger, { sessionId: 'cs_1', orgId: 'org-1' })).toBe(true);
    await settleInvoices(source, ledger, ['sub_1'], NOW);

    const answers = await Promise.all(ledger.grantMonthly.mock.results.map((result) => result.value));

    expect(answers).toEqual([true, false]);
  });

  it('grants a late payment of the current period when the retry succeeds days after the invoice', async () => {
    const ledger = ledgerOf();

    const outcome = await settleInvoices(sourceOf([invoice({ id: 'in_late' })]), ledger, ['sub_1'], NOW);

    expect(outcome.granted).toBe(1);
    expect(ledger.grantMonthly).toHaveBeenCalledWith('org-1', SMALL.credits, 'in_late', PERIOD_END);
  });

  it('grants nothing for a period that ended before the payment arrived', async () => {
    const ledger = ledgerOf();

    const outcome = await settleInvoices(sourceOf([invoice({ periodEnd: PAST_END })]), ledger, ['sub_1'], NOW);

    expect(outcome.granted).toBe(0);
  });

  it('never grants for an invoice that is still unpaid', async () => {
    const ledger = ledgerOf();

    await settleInvoices(sourceOf([invoice({ paid: false })]), ledger, ['sub_1'], NOW);

    expect(ledger.grantMonthly).not.toHaveBeenCalled();
  });

  it('takes back the refunded share of the current invoice', async () => {
    const ledger = ledgerOf();
    ledger.revokeMonthly.mockResolvedValue(1000);

    const outcome = await settleInvoices(sourceOf([invoice()], { refunded: 1220, paid: 2440 }), ledger, ['sub_1'], NOW);

    expect(ledger.revokeMonthly).toHaveBeenCalledWith('in_1', 1220, 2440);
    expect(outcome.revoked).toBe(1000);
  });

  it('does not look for refunds on an invoice whose month is over', async () => {
    const ledger = ledgerOf();
    const source = sourceOf([invoice({ periodEnd: PAST_END })]);

    await settleInvoices(source, ledger, ['sub_1'], NOW);

    expect(source.refund).not.toHaveBeenCalled();
  });

  it('asks nothing of the ledger when a refund is zero', async () => {
    const ledger = ledgerOf();

    await settleInvoices(sourceOf([invoice()]), ledger, ['sub_1'], NOW);

    expect(ledger.revokeMonthly).not.toHaveBeenCalled();
  });
});

describe('verifying a checkout the customer just came back from', () => {
  it('refuses the checkout of another team', async () => {
    const ledger = ledgerOf();

    expect(await verifyPlanCheckout(sourceOf([invoice()]), ledger, { sessionId: 'cs_1', orgId: 'org-other' })).toBe(false);
    expect(ledger.grantMonthly).not.toHaveBeenCalled();
  });

  it('refuses a session that is none of ours', async () => {
    expect(await verifyPlanCheckout(sourceOf([invoice()]), ledgerOf(), { sessionId: 'cs_unknown', orgId: 'org-1' })).toBe(false);
  });

  it('says it is not paid and grants nothing while its invoice is still unpaid', async () => {
    const ledger = ledgerOf();

    expect(await verifyPlanCheckout(sourceOf([invoice({ paid: false })]), ledger, { sessionId: 'cs_1', orgId: 'org-1' })).toBe(false);
    expect(ledger.grantMonthly).not.toHaveBeenCalled();
  });
});
