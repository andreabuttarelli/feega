import { describe, expect, it } from 'vitest';
import { openLedgerDb } from './ledger-db.fixture';

const SMALL = 1300;
const LARGE = 6500;
const MONTH = '30 days';
const NOW = '0 seconds';

describe('App Store credits belong to the period, not to the transaction', () => {
  it('gives an upgrade mid-month only the difference, never both plans', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantStore(SMALL, 'tx-1', MONTH, NOW);

    expect(await ledger.grantStore(LARGE, 'tx-2', MONTH, NOW)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: LARGE });
  });

  it('grants a renewal in full', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantStore(SMALL, 'tx-1', '2 hours', NOW);

    expect(await ledger.grantStore(SMALL, 'tx-2', MONTH, NOW)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: SMALL * 2 });
  });

  it('grants a downgrade only at its renewal, in full', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantStore(LARGE, 'tx-1', '1 hour', NOW);

    expect(await ledger.grantStore(SMALL, 'tx-2', MONTH, NOW)).toBe(true);

    expect(await ledger.buckets()).toMatchObject({ monthly: LARGE + SMALL });
  });

  it('grants the same transaction once', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantStore(SMALL, 'tx-1', MONTH, NOW);

    expect(await ledger.grantStore(SMALL, 'tx-1', MONTH, NOW)).toBe(false);
  });

  it('grants nothing for a smaller plan that arrives mid-month', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantStore(LARGE, 'tx-1', MONTH, NOW);

    expect(await ledger.grantStore(SMALL, 'tx-2', MONTH, NOW)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: LARGE });
  });
});
