import { describe, expect, it } from 'vitest';
import { openLedgerDb } from '$lib/server/ai-credits/ledger-db.fixture';
import { grantProCredits, PRO_CREDITS_PER_EDITOR } from './pro-credits';

const ORG = 'unused-by-the-fixture';
const NOW_MS = Date.parse('2026-12-01T00:00:00.000Z');

async function grantsOn(ledger: Awaited<ReturnType<typeof openLedgerDb>>, invoiceId: string, editors: number) {
  return grantProCredits((_orgId, credits, key, periodEnd) => ledger.grantMonth(credits, key, `${periodEnd.getTime() - Date.now()} milliseconds`), { orgId: ORG, invoiceId, editors, nowMs: NOW_MS });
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

  it('leaves a pack alone', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(600);

    await grantsOn(ledger, 'in_1', 2);

    expect(await ledger.buckets()).toMatchObject({ monthly: 600, extra: 600 });
  });
});
