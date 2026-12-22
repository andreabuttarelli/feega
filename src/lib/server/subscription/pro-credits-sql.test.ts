import { describe, expect, it } from 'vitest';
import { openLedgerDb } from '$lib/server/ai-credits/ledger-db.fixture';
import { grantProCredits, monthOfYearGrantOf, PRO_CREDITS_PER_EDITOR } from './pro-credits';

const ORG = 'unused-by-the-fixture';
const SUBSCRIPTION_ENDS = new Date(Date.now() + 20 * 86_400_000);

async function grantsOn(ledger: Awaited<ReturnType<typeof openLedgerDb>>, invoiceId: string, editors: number) {
  return grantProCredits((_orgId, credits, key, periodEnd, periodKey) => ledger.grantPeriod(credits, key, periodKey ?? '', `${periodEnd.getTime() - Date.now()} milliseconds`), { orgId: ORG, invoiceId, editors, nowMs: Date.now(), subscriptionEndsAt: SUBSCRIPTION_ENDS });
}

describe('Pro credits through the real ledger functions', () => {
  it('gives two paid editors 300 credits each in the monthly bucket', async () => {
    const ledger = await openLedgerDb();

    expect(await grantsOn(ledger, 'in_1', 2)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: 2 * PRO_CREDITS_PER_EDITOR, extra: 0 });
  });

  it('gives the same invoice once, however many times it is delivered', async () => {
    const ledger = await openLedgerDb();
    await grantsOn(ledger, 'in_1', 2);

    expect(await grantsOn(ledger, 'in_1', 2)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 2 * PRO_CREDITS_PER_EDITOR });
  });

  it('grants only the seat added mid-month, on its own invoice', async () => {
    const ledger = await openLedgerDb();
    await grantsOn(ledger, 'in_1', 2);

    expect(await grantsOn(ledger, 'in_2', 3)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: 3 * PRO_CREDITS_PER_EDITOR });
  });

  it('leaves a pack alone', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(600);

    await grantsOn(ledger, 'in_1', 2);

    expect(await ledger.buckets()).toMatchObject({ monthly: 600, extra: 600 });
  });

  describe('a yearly subscription', () => {
    const YEAR_END = new Date(Date.UTC(2027, 11, 1));
    const at = (month: number, day: number) => Date.UTC(2027, month, day);

    const monthOn = async (ledger: Awaited<ReturnType<typeof openLedgerDb>>, nowMs: number, editors: number) => {
      const grant = monthOfYearGrantOf({ orgId: ORG, editors, periodEnd: YEAR_END, nowMs })!;

      return ledger.grantPeriod(grant.credits, grant.key, grant.periodKey, '20 days');
    };

    it('grants 300 per editor for the month that opens, not the year', async () => {
      const ledger = await openLedgerDb();

      expect(await monthOn(ledger, at(0, 5), 2)).toBe(true);

      expect(await ledger.buckets()).toMatchObject({ monthly: 600 });
    });

    it('grants a month once however many times the hourly run sees it', async () => {
      const ledger = await openLedgerDb();
      await monthOn(ledger, at(0, 5), 2);

      expect(await monthOn(ledger, at(0, 9), 2)).toBe(false);
      expect(await monthOn(ledger, at(0, 30), 2)).toBe(false);

      expect(await ledger.buckets()).toMatchObject({ monthly: 600 });
    });

    it('grants the next month when it opens', async () => {
      const ledger = await openLedgerDb();
      await monthOn(ledger, at(0, 5), 2);

      expect(await monthOn(ledger, at(1, 3), 2)).toBe(true);

      expect(await ledger.buckets()).toMatchObject({ monthly: 1200 });
    });

    it('grants a seat added mid-month only its own 300', async () => {
      const ledger = await openLedgerDb();
      await monthOn(ledger, at(0, 5), 2);

      expect(await monthOn(ledger, at(0, 20), 3)).toBe(true);

      expect(await ledger.buckets()).toMatchObject({ monthly: 900 });
    });

    it('grants nothing once the paid year has ended', () => {
      expect(monthOfYearGrantOf({ orgId: ORG, editors: 2, periodEnd: YEAR_END, nowMs: YEAR_END.getTime() + 1 })).toBeNull();
    });
  });
});
