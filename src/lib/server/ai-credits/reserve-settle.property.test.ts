import { describe, expect, it } from 'vitest';
import { openLedgerDb, type LedgerDb } from './ledger-db.fixture';

const SEEDS = [1, 7, 42, 2026, 90210];
const STEPS = 120;
const MILLI = 1000;
const GRANTED = 40;

const generator = (seed: number) => {
  let state = seed;

  return (below: number) => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;

    return state % below;
  };
};

type Spend = { id: string; credits: number; settled: boolean };

const attempt = async (work: () => Promise<unknown>) => {
  try {
    await work();
  } catch {
    return;
  }
};

async function play(ledger: LedgerDb, seed: number) {
  const next = generator(seed);
  const spends: Spend[] = [];
  let reportedMilli = 0;
  let granted = GRANTED;
  await ledger.grantPack(GRANTED);

  for (let step = 0; step < STEPS; step += 1) {
    const choice = next(6);
    const open = spends.filter((spend) => !spend.settled);

    if (choice === 0) {
      const id = `req-${step}`;
      const credits = 1 + next(5);
      const before = (await ledger.spendable()) - (await ledger.openHeld());
      const outcome = await ledger.reserve(id, credits);

      expect(outcome === 'ok').toBe(before >= credits);
      if (outcome === 'ok') {
        spends.push({ id, credits, settled: false });
      }
    }

    if (choice === 1 && open.length) {
      const spend = open[next(open.length)];
      const cost = next(spend.credits * MILLI * 2 + 1);
      await ledger.settle(spend.id, cost);
      spend.settled = true;
      reportedMilli += cost;
    }

    if (choice === 2 && spends.length) {
      const spend = spends[next(spends.length)];
      const debitedBefore = await ledger.debited();
      if (spend.settled) {
        expect(await ledger.statusOf(spend.id), `${spend.id} step ${step}`).not.toBe('open');
        expect(await ledger.settle(spend.id, MILLI * 3)).toBe(0);
        expect(await ledger.debited()).toBe(debitedBefore);
      }
    }

    if (choice === 3 && spends.length) {
      const spend = spends[next(spends.length)];
      const heldBefore = await ledger.openHeld();
      await attempt(() => ledger.reserve(spend.id, spend.credits));
      expect(await ledger.openHeld()).toBe(heldBefore);
    }

    if (choice === 4 && open.length) {
      const spend = open[next(open.length)];
      const done = next(spend.credits * MILLI + 1);
      await ledger.forward(spend.id);
      await ledger.progress(spend.id, done);
      await ledger.closeStale();
      for (const stale of spends.filter((one) => !one.settled)) {
        stale.settled = true;
      }
      reportedMilli += done;
    }

    if (choice === 5) {
      granted += 2;
      await ledger.grantPack(2);
    }

    expect(await ledger.spendable()).toBeGreaterThanOrEqual(0);
    expect(await ledger.net()).toBeGreaterThanOrEqual(0);
    expect(await ledger.debited()).toBeLessThanOrEqual(granted);
    expect(await ledger.debited() * MILLI).toBeLessThanOrEqual(reportedMilli);
  }
}

describe('reserve then settle, whatever the order of what happens', () => {
  it.each(SEEDS)('never goes below zero and never charges more than was used, seed %i', async (seed) => {
    await play(await openLedgerDb(), seed);
  });

  it('lets only one of two spenders hold the last credits', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(3);

    expect(await ledger.reserve('a', 2)).toBe('ok');
    expect(await ledger.reserve('b', 2)).toBe('insufficient');
    expect(await ledger.reserve('c', 1)).toBe('ok');
  });

  it('charges what was used when a spender dies between reserve and settle, and frees the rest', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(10);
    await ledger.reserve('crashed', 5);
    await ledger.forward('crashed');
    await ledger.progress('crashed', 2_500);

    await ledger.closeStale();

    expect(await ledger.openHeld()).toBe(0);
    expect(await ledger.debited()).toBe(2);
    expect(await ledger.spendable()).toBe(8);
  });

  it('charges nothing for a hold that never reached the provider', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(10);
    await ledger.reserve('never-sent', 5);

    await ledger.closeStale();

    expect(await ledger.debited()).toBe(0);
    expect(await ledger.spendable()).toBe(10);
  });

  it('charges a retried settle once', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(10);
    await ledger.reserve('once', 3);

    expect(await ledger.settle('once', 2_000)).toBe(2);
    expect(await ledger.settle('once', 2_000)).toBe(0);
    expect(await ledger.debited()).toBe(2);
  });

  it('carries the fractions of a credit so minutes of a machine add up to what they cost', async () => {
    const ledger = await openLedgerDb();
    await ledger.grantPack(100);
    const perMinute = Math.round((16 * MILLI) / 60);

    for (let minute = 0; minute < 60; minute += 1) {
      expect(await ledger.reserve(`machine-${minute}`, 1)).toBe('ok');
      await ledger.settle(`machine-${minute}`, perMinute);
    }

    expect(await ledger.debited()).toBe(16);
  });
});
