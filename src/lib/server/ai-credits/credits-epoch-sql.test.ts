import { describe, expect, it } from 'vitest';
import { openLedgerDb, ORG } from './ledger-db.fixture';

const BEFORE_EPOCH = '2026-11-10T00:00:00Z';
const OLD_DEBIT = 29_000;
const OLD_MANUAL = 2_100_000;
const BOUGHT = 2000;

async function oldRow(db: Awaited<ReturnType<typeof openLedgerDb>>['db'], kind: string, source: string, amount: number) {
  await db.query(`insert into public.credit_ledger (org_id, kind, source, amount, created_at) values ($1, $2, $3, $4, $5)`, [ORG, kind, source, amount, BEFORE_EPOCH]);
}

describe('credits count only from the start of the new product', () => {
  it('old debits of the previous product do not eat a new purchase', async () => {
    const ledger = await openLedgerDb();
    await oldRow(ledger.db, 'debit', 'ai_usage', OLD_DEBIT);
    await ledger.grantPack(BOUGHT);

    expect(await ledger.spendable()).toBe(BOUGHT);
    expect(await ledger.net()).toBe(BOUGHT);
  });

  it('an old manual million is worth nothing', async () => {
    const ledger = await openLedgerDb();
    await oldRow(ledger.db, 'grant', 'manual', OLD_MANUAL);

    expect(await ledger.spendable()).toBe(0);
    expect(await ledger.net()).toBe(0);
  });

  it('an old purchase grant does not come back to life', async () => {
    const ledger = await openLedgerDb();
    await oldRow(ledger.db, 'grant', 'one_time_purchase', BOUGHT);

    expect(await ledger.spendable()).toBe(0);
  });

  it('a refund of a new purchase still works', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(BOUGHT);
    await ledger.db.query(`insert into public.credit_ledger (org_id, kind, source, amount) values ($1, 'debit', 'refund', 500)`, [ORG]);

    expect(await ledger.spendable()).toBe(BOUGHT - 500);
  });
});
