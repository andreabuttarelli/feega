import { describe, expect, it } from 'vitest';
import { openLedgerDb } from './ledger-db.fixture';

const MILLI = 1000;

describe('one balance, spent on AI and on machines', () => {
  it('tells this month\'s machine use from AI use and keeps the month\'s size', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantMonth(2000, 'in_1');
    await ledger.reserve('m1', 10, 'machine');
    await ledger.settle('m1', 10 * MILLI);
    await ledger.reserve('a1', 4, 'claude-sonnet-5-6');
    await ledger.settle('a1', 4 * MILLI);

    expect(await ledger.buckets()).toMatchObject({ monthly: 1986, monthly_total: 2000, machine_used: 10, ai_used: 4 });
  });
});
