import { describe, expect, it } from 'vitest';
import { openLedgerDb } from '$lib/server/ai-credits/ledger-db.fixture';
import { grantProCredits, PRO_CREDITS_PER_EDITOR } from './pro-credits';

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
});
