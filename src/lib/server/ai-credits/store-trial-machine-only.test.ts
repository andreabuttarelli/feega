import { describe, expect, it } from 'vitest';
import { openLedgerDb, ORG } from './ledger-db.fixture';

const TRIAL = 300;
const PAID = 1000;
const WEEK = '7 days';
const AI_MODEL = 'claude-sonnet-5-6';
const MILLI = 1000;

type Ledger = Awaited<ReturnType<typeof openLedgerDb>>;

async function trialOnly() {
  const ledger = await openLedgerDb();
  await ledger.grantTrial(TRIAL, 'tx-trial', WEEK);

  return ledger;
}

async function trialAndPaid() {
  const ledger = await trialOnly();
  await ledger.grantPack(PAID);

  return ledger;
}

const trialLeft = async (ledger: Ledger) => (await ledger.db.query<{ n: number }>('select public.trial_credits_left($1) as n', [ORG])).rows[0].n;

describe('trial credits pay for machines only', () => {
  it('a team with only trial credits cannot start an AI call', async () => {
    const ledger = await trialOnly();

    expect(await ledger.reserve('ai-1', 1, AI_MODEL)).toBe('trial_only');
    expect(await ledger.openHeld()).toBe(0);
    expect(await ledger.net()).toBe(TRIAL);
  });

  it('whatever the model, the trial credits stay untouched', async () => {
    const ledger = await trialOnly();

    expect(await ledger.spendable()).toBe(0);
    expect(await ledger.reserve('ai-2', 5, 'claude-opus-4-8')).toBe('trial_only');
    expect(await ledger.net()).toBe(TRIAL);
  });

  it('the old direct debit refuses the trial credits too', async () => {
    const ledger = await trialOnly();

    const { rows } = await ledger.db.query<{ taken: number }>('select public.debit_credits($1, 10, $2) as taken', [ORG, 'legacy-1']);

    expect(rows[0].taken).toBe(0);
    expect(await ledger.net()).toBe(TRIAL);
  });

  it('a team with only trial credits runs a machine on them', async () => {
    const ledger = await trialOnly();

    expect(await ledger.reserve('machine-1', 1)).toBe('ok');
    expect(await ledger.settle('machine-1', 20 * MILLI)).toBe(20);

    expect(await trialLeft(ledger)).toBe(TRIAL - 20);
    expect(await ledger.net()).toBe(TRIAL - 20);
  });

  it('a team with trial and paid credits spends the paid ones on AI', async () => {
    const ledger = await trialAndPaid();

    expect(await ledger.reserve('ai-3', 10, AI_MODEL)).toBe('ok');
    expect(await ledger.settle('ai-3', 10 * MILLI)).toBe(10);

    expect(await trialLeft(ledger)).toBe(TRIAL);
    expect(await ledger.net()).toBe(TRIAL + PAID - 10);
    expect(await ledger.spendable()).toBe(PAID - 10);
  });

  it('a team with trial and paid credits spends the trial first on machines', async () => {
    const ledger = await trialAndPaid();

    await ledger.reserve('machine-2', 1);
    await ledger.settle('machine-2', 100 * MILLI);

    expect(await trialLeft(ledger)).toBe(TRIAL - 100);
    expect(await ledger.spendable()).toBe(PAID);
  });

  it('a machine that outlasts the trial credits spills into the paid ones, never the other way', async () => {
    const ledger = await trialAndPaid();

    await ledger.reserve('machine-3', 1);
    await ledger.settle('machine-3', (TRIAL + 50) * MILLI);

    expect(await trialLeft(ledger)).toBe(0);
    expect(await ledger.spendable()).toBe(PAID - 50);
  });

  it('trial credits that expired are gone for machines too', async () => {
    const ledger = await trialOnly();
    await ledger.db.query(`update public.credit_ledger set expires_at = now() - interval '1 minute' where source = 'trial_credits'`);

    expect(await ledger.reserve('machine-4', 1)).toBe('insufficient');
  });

  it('a machine stops at zero: nothing more is taken', async () => {
    const ledger = await trialOnly();

    await ledger.reserve('machine-5', 1);
    await ledger.settle('machine-5', TRIAL * MILLI);

    expect(await ledger.reserve('machine-6', 1)).toBe('insufficient');
    expect(await ledger.net()).toBe(0);
  });
});
