import { describe, expect, it } from 'vitest';
import { CreditCurrency } from '$lib/credit-ladder';
import { plansOf, AddOnKind } from '$lib/credit-plans';
import { openLedgerDb } from './ledger-db.fixture';
import { InvoiceReason, grantOf, type PlanInvoice } from './plan-invoices';

const EDITOR_CREDITS = 300;
const PERIOD = 'pro:org:2027-01-01';
const NEXT_PERIOD = 'pro:org:2027-02-01';
const SHORT_WAIT_MS = 1200;

const owedFor = (editors: number) => editors * EDITOR_CREDITS;

describe('credits belong to the billing period, not to the invoice', () => {
  it('grants only the third seat when it is added mid-month: 600, then 300, 900 in all', async () => {
    const ledger = await openLedgerDb();

    expect(await ledger.grantPeriod(owedFor(2), 'in_1', PERIOD)).toBe(true);
    expect(await ledger.grantPeriod(owedFor(3), 'in_2', PERIOD)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: 900 });
  });

  it('grants nothing when a seat is removed and added back in the same period', async () => {
    const ledger = await ledger_with(3);

    expect(await ledger.grantPeriod(owedFor(2), 'in_2', PERIOD)).toBe(false);
    expect(await ledger.grantPeriod(owedFor(3), 'in_3', PERIOD)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 900 });
  });

  it('grants the same invoice once', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPeriod(owedFor(2), 'in_1', PERIOD);

    expect(await ledger.grantPeriod(owedFor(2), 'in_1', PERIOD)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 600 });
  });

  it('gives the same total when two invoices of one period arrive in the wrong order', async () => {
    const ledger = await openLedgerDb();

    await ledger.grantPeriod(owedFor(3), 'in_2', PERIOD);
    expect(await ledger.grantPeriod(owedFor(2), 'in_1', PERIOD)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 900 });
  });

  it('grants a renewal in full, and the old period rest expires as it does today', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPeriod(owedFor(2), 'in_1', PERIOD, '1 second');
    await new Promise((resolve) => setTimeout(resolve, SHORT_WAIT_MS));

    expect(await ledger.grantPeriod(owedFor(2), 'in_2', NEXT_PERIOD)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: 600 });
  });

  it('grants a renewal in full even when it arrives before the old period expires', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPeriod(owedFor(2), 'in_1', PERIOD, '2 days');

    expect(await ledger.grantPeriod(owedFor(2), 'in_2', NEXT_PERIOD)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: 1200 });
  });

  it('grants nothing for a zero or negative amount owed', async () => {
    const ledger = await openLedgerDb();

    expect(await ledger.grantPeriod(0, 'in_0', PERIOD)).toBe(false);
    expect(await ledger.grantPeriod(-300, 'in_neg', PERIOD)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 0 });
  });

  it('never gives back what a refund took, in the same period', async () => {
    const ledger = await ledger_with(3);
    await ledger.revoke('in_1');

    expect(await ledger.grantPeriod(owedFor(3), 'in_2', PERIOD)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 0 });
  });

  it('gives an upgrade from 2,000 to 5,000 only the 3,000 more, never 7,000', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPeriod(2000, 'in_small', 'plan:org:2027-01-01');

    expect(await ledger.grantPeriod(5000, 'in_upgrade', 'plan:org:2027-01-01')).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: 5000 });
  });

  it('gives a web upgrade in mid-month the prorated credits through the real ledger, never 7,000', async () => {
    const [small, , large] = plansOf(AddOnKind.AiCredits);
    const ledger = await openLedgerDb();
    const base: PlanInvoice = { id: 'in_1', orgId: 'org', plan: small, currency: CreditCurrency.Eur, reason: InvoiceReason.Create, paid: true, amountPaid: 2000, totalExcludingTax: 2000, prorationNet: 0, periodEnd: new Date(Date.now() + 15 * 86_400_000) };
    const upgrade: PlanInvoice = { ...base, id: 'in_up', plan: large, reason: InvoiceReason.Update, amountPaid: 1500, totalExcludingTax: 1500, prorationNet: 1500 };

    for (const invoice of [base, upgrade]) {
      const grant = grantOf(invoice)!;
      await ledger.grantMonth(grant.credits, grant.invoiceId);
    }

    const { monthly } = await ledger.buckets();
    expect(monthly).toBe(3500);
    expect(monthly).toBeLessThanOrEqual(5000);
  });

  it('keeps a grant without a period as the invoice grant it always was', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantMonth(1300, 'rc:1');

    expect(await ledger.grantMonth(1300, 'rc:1')).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 1300 });
  });
});

async function ledger_with(editors: number) {
  const ledger = await openLedgerDb();
  await ledger.grantPeriod(owedFor(editors), 'in_1', PERIOD);

  return ledger;
}
