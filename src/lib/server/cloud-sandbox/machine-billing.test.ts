import { describe, expect, it } from 'vitest';
import { MachineProvider, MINUTE_MS } from '$lib/machine-rates';
import { chargeMachines, warningOf, type Charging, type RunningMachine } from './machine-billing';

const START = 1_000_000;

function setup(machines: RunningMachine[], balance = 1000) {
  const charged = new Map(machines.map((m) => [m.id, m.chargedMinutes]));
  const taken: { id: string; millicredits: number }[] = [];
  const settled = new Set<string>();
  let left = balance;

  const charging: Charging = {
    running: async () => machines.map((m) => ({ ...m, chargedMinutes: charged.get(m.id) ?? 0 })),
    markCharged: async (id, minutes) => void charged.set(id, minutes),
    reserve: async () => {
      if (left < 1) {
        return false;
      }
      return true;
    },
    settle: async (requestId, millicredits) => {
      if (settled.has(requestId)) {
        return;
      }
      settled.add(requestId);
      taken.push({ id: requestId, millicredits });
      left -= millicredits / 1000;
    },
    note: () => undefined
  };

  return { charging, charged, taken };
}

const machine = (over: Partial<RunningMachine> = {}): RunningMachine => ({ id: 's1', orgId: 'o1', provider: MachineProvider.Vercel, startedAtMs: START, chargedMinutes: 0, ...over });

describe('charging running machines by the minute', () => {
  it('charges each whole minute once at the provider rate', async () => {
    const { charging, charged, taken } = setup([machine()]);

    await chargeMachines(charging, START + 3 * MINUTE_MS + 30_000);

    expect(taken.map((t) => t.id)).toEqual(['machine:s1:0', 'machine:s1:1', 'machine:s1:2']);
    expect(taken.every((t) => t.millicredits === 333)).toBe(true);
    expect(charged.get('s1')).toBe(3);
  });

  it('charges nothing twice when the tick runs again', async () => {
    const { charging, taken } = setup([machine()]);

    await chargeMachines(charging, START + 2 * MINUTE_MS);
    await chargeMachines(charging, START + 2 * MINUTE_MS + 10_000);

    expect(taken).toHaveLength(2);
  });

  it('charges the minutes a missed tick left behind', async () => {
    const { charging, taken } = setup([machine({ chargedMinutes: 5 })]);

    await chargeMachines(charging, START + 8 * MINUTE_MS);

    expect(taken.map((t) => t.id)).toEqual(['machine:s1:5', 'machine:s1:6', 'machine:s1:7']);
  });

  it.each([
    [1000, 100, null],
    [200, 1000, 'low_20'],
    [50, 1000, 'low_5'],
    [49, 1000, 'low_5']
  ])('warns by level: %i left of %i is %s', (left, total, level) => {
    expect(warningOf(left, total)).toBe(level);
  });

  it('notes a warning from the real balance after charging', async () => {
    const { charging } = setup([machine()]);
    const notes: { event: string; warning?: string }[] = [];

    await chargeMachines({ ...charging, level: async () => ({ left: 40, total: 1000 }), note: (event, fields) => void notes.push({ event, ...fields }) }, START + MINUTE_MS);

    expect(notes).toContainEqual(expect.objectContaining({ event: 'credits_warning', warning: 'low_5' }));
  });

  it('stops at an empty balance and reports the team', async () => {
    const { charging, charged } = setup([machine()], 0);

    const out = await chargeMachines(charging, START + 3 * MINUTE_MS);

    expect(out.exhausted).toEqual(['o1']);
    expect(charged.get('s1')).toBe(0);
  });
});
