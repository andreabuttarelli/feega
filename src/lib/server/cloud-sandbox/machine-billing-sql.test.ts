import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MachineProvider, MINUTE_MS } from '$lib/machine-rates';
import { ORG, openLedgerDb, type LedgerDb } from '../ai-credits/ledger-db.fixture';
import { chargeMachines, type Charging } from './machine-billing';

const START = Date.UTC(2026, 11, 23, 12, 0, 0);
const MIGRATION = join(process.cwd(), 'supabase/migrations/20261223140000_feega_machine_charges.sql');
const PRICE = 333;

async function open(credits: number) {
  const ledger = await openLedgerDb();
  await ledger.db.exec(`create table public.cloud_sandboxes (id text primary key, org_id uuid not null, started_at timestamptz, state text not null default 'running')`);
  await ledger.db.exec(readFileSync(MIGRATION, 'utf8'));
  await ledger.db.query(`insert into public.cloud_sandboxes (id, org_id, started_at) values ('s1', $1, $2)`, [ORG, new Date(START).toISOString()]);
  await ledger.grantPack(credits);

  return ledger;
}

const charging = (ledger: LedgerDb): Charging => ({
  running: async () =>
    (await ledger.db.query<{ id: string; org_id: string; started_at: string; charged_minutes: number }>(`select id, org_id, started_at, charged_minutes from public.cloud_sandboxes where state = 'running'`)).rows.map((r) => ({
      id: r.id,
      orgId: r.org_id,
      provider: MachineProvider.Vercel,
      startedAtMs: new Date(r.started_at).getTime(),
      chargedMinutes: r.charged_minutes,
      endedAtMs: null
    })),
  markCharged: async (id, minutes) => void (await ledger.db.query(`update public.cloud_sandboxes set charged_minutes = greatest(charged_minutes, $2) where id = $1`, [id, minutes])),
  reserve: async (requestId) => {
    try {
      return (await ledger.reserve(requestId, 1)) === 'ok';
    } catch (error) {
      if (/duplicate key/i.test(String(error))) {
        return true;
      }
      throw error;
    }
  },
  settle: async (requestId, millicredits) => void (await ledger.settle(requestId, millicredits)),
  note: () => undefined
});

const chargedMinutes = async (ledger: LedgerDb) => (await ledger.db.query<{ n: number }>(`select charged_minutes as n from public.cloud_sandboxes where id = 's1'`)).rows[0].n;

describe('charging machines against the real ledger functions and the migration', () => {
  it('charges 10 minutes at the rate and no more when two ticks run at once', async () => {
    const ledger = await open(100);
    const port = charging(ledger);
    const nowMs = START + 10 * MINUTE_MS + 5_000;

    await Promise.all([chargeMachines(port, nowMs), chargeMachines(port, nowMs)]);

    expect(await chargedMinutes(ledger)).toBe(10);
    expect(await ledger.debited()).toBe(3);
    expect(await ledger.openHeld()).toBe(0);
  });

  it('catches up the minutes a missed tick left behind', async () => {
    const ledger = await open(100);
    const port = charging(ledger);

    await chargeMachines(port, START + 2 * MINUTE_MS);
    await chargeMachines(port, START + 30 * MINUTE_MS);

    expect(await chargedMinutes(ledger)).toBe(30);
    expect(Math.floor((PRICE * 30) / 1000)).toBe(9);
    expect(await ledger.debited()).toBe(9);
  });

  it('charges only whole minutes for a machine stopped mid-minute', async () => {
    const ledger = await open(100);
    await chargeMachines(charging(ledger), START + 3 * MINUTE_MS + 59_000);

    expect(await chargedMinutes(ledger)).toBe(3);
  });

  it('reports the team when the balance runs out and never goes below zero', async () => {
    const ledger = await open(2);

    const out = await chargeMachines(charging(ledger), START + 60 * MINUTE_MS);

    expect(out.exhausted).toEqual([ORG]);
    expect(await ledger.spendable()).toBeGreaterThanOrEqual(0);
    expect(await ledger.net()).toBeGreaterThanOrEqual(0);
  });
});
