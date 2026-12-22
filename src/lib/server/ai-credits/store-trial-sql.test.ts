import { describe, expect, it } from 'vitest';
import { openLedgerDb } from './ledger-db.fixture';

const TRIAL = 300;
const SMALL = 1300;
const WEEK = '7 days';
const MONTH = '37 days';

async function ledgerWithTrial() {
  const ledger = await openLedgerDb();
  await ledger.grantTrial(TRIAL, 'tx-trial', WEEK);

  return ledger;
}

describe('the App Store trial through the real ledger functions', () => {
  it('grants the trial credits once, however often the transaction is delivered', async () => {
    const ledger = await openLedgerDb();

    expect(await ledger.grantTrial(TRIAL, 'tx-trial', WEEK)).toBe('saved');
    expect(await ledger.grantTrial(TRIAL, 'tx-trial', WEEK)).toBe('already_saved');

    expect(await ledger.buckets()).toMatchObject({ monthly: TRIAL });
  });

  it('gives a team one trial, whichever Apple account asks', async () => {
    const ledger = await ledgerWithTrial();

    expect(await ledger.grantTrial(TRIAL, 'tx-other-apple-id', WEEK)).toBe('trial_used');

    expect(await ledger.buckets()).toMatchObject({ monthly: TRIAL });
  });

  it('adds the full plan at the first paid renewal, next to the trial credits that end with it', async () => {
    const ledger = await ledgerWithTrial();

    expect(await ledger.grantStore(SMALL, 'tx-paid-1', MONTH, '0 seconds')).toBe(true);
    expect(await ledger.grantStore(SMALL, 'tx-paid-1', MONTH, '0 seconds')).toBe(false);

    expect(await ledger.buckets()).toMatchObject({ monthly: TRIAL + SMALL });
  });
});
