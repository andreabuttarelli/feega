import { describe, expect, it } from 'vitest';
import { openLedgerDb } from './ledger-db.fixture';

const STORE_PURCHASE = 'rc:2000000111';
const STORE_RENEWAL = 'rc:2000000222';
const MILLI = 1000;

describe('credits granted from a store transaction through the same ledger functions', () => {
  it('grants a purchase once, however many times the event is delivered', async () => {
    const ledger = await openLedgerDb();

    expect(await ledger.grantMonth(1300, STORE_PURCHASE)).toBe(true);
    expect(await ledger.grantMonth(1300, STORE_PURCHASE)).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: 1300, extra: 0 });
  });

  it('does not add up month over month: the renewal replaces what the purchase left', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantMonth(1300, STORE_PURCHASE, '1 second');
    await new Promise((resolve) => setTimeout(resolve, 1200));

    await ledger.grantMonth(1300, STORE_RENEWAL);

    expect(await ledger.buckets()).toMatchObject({ monthly: 1300, extra: 0 });
  });

  it('takes back only the unspent part on a refund, and only once', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantMonth(1300, STORE_PURCHASE);
    await ledger.reserve('use', 5);
    await ledger.settle('use', 300 * MILLI);
    await ledger.closeStale();

    expect(await ledger.revoke(STORE_PURCHASE)).toBe(1000);
    expect(await ledger.revoke(STORE_PURCHASE)).toBe(0);
    expect(await ledger.buckets()).toMatchObject({ monthly: 0, extra: 0 });
  });

  it('leaves packs alone when a store grant is refunded', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(600);
    await ledger.grantMonth(1300, STORE_PURCHASE);

    await ledger.revoke(STORE_PURCHASE);

    expect(await ledger.buckets()).toMatchObject({ monthly: 0, extra: 600 });
  });

  it('keeps a store grant and a web invoice apart even when they have the same number', async () => {
    const ledger = await openLedgerDb();

    expect(await ledger.grantMonth(1300, 'rc:in_1')).toBe(true);
    expect(await ledger.grantMonth(2000, 'in_1')).toBe(true);
  });
});
