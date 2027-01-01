import { describe, expect, it } from 'vitest';
import { MachineProvider, MachineSize, MINUTE_MS } from '$lib/machine-rates';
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

const machine = (over: Partial<RunningMachine> = {}): RunningMachine => ({ id: 's1', orgId: 'o1', provider: MachineProvider.Vercel, startedAtMs: START, chargedMinutes: 0, endedAtMs: null, ...over });

describe('charging running machines by the minute', () => {
  it.each([
    [MachineSize.TwoCpuFourGb, 5],
    [MachineSize.FourCpuEightGb, 10],
    [MachineSize.FourCpuSixteenGb, 15]
  ])('charges an hour of a %s machine %i credits', async (size, credits) => {
    const { charging, taken } = setup([machine({ provider: MachineProvider.Agent37, size })]);

    await chargeMachines(charging, START + 60 * MINUTE_MS);

    expect(Math.round(taken.reduce((sum, one) => sum + one.millicredits, 0) / 1000)).toBe(credits);
  });

  it('charges each whole minute once at the provider rate', async () => {
    const { charging, charged, taken } = setup([machine()]);

    await chargeMachines(charging, START + 3 * MINUTE_MS + 30_000);

    expect(taken.map((t) => t.id)).toEqual(['machine:s1:1000:0', 'machine:s1:1000:1', 'machine:s1:1000:2']);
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

    expect(taken.map((t) => t.id)).toEqual(['machine:s1:1000:5', 'machine:s1:1000:6', 'machine:s1:1000:7']);
  });

  it('charges a stopped machine up to its stop, the last partial minute as the provider bills it, and no further', async () => {
    const { charging, taken } = setup([machine({ endedAtMs: START + 4 * MINUTE_MS + 20_000 })]);

    await chargeMachines(charging, START + 40 * MINUTE_MS);

    expect(taken.map((t) => t.id)).toEqual(['machine:s1:1000:0', 'machine:s1:1000:1', 'machine:s1:1000:2', 'machine:s1:1000:3', 'machine:s1:1000:4']);
  });

  it('charges one minute for a machine stopped inside its first minute', async () => {
    const { charging, taken } = setup([machine({ endedAtMs: START + 5_000 })]);

    await chargeMachines(charging, START + 10 * MINUTE_MS);

    expect(taken.map((t) => t.id)).toEqual(['machine:s1:1000:0']);
  });

  it('charges nothing more once a stopped machine is paid up', async () => {
    const { charging, taken } = setup([machine({ endedAtMs: START + 3 * MINUTE_MS, chargedMinutes: 3 })]);

    await chargeMachines(charging, START + 40 * MINUTE_MS);

    expect(taken).toEqual([]);
  });

  it('charges a reopened machine from its first minute again, even where the last session was paid', async () => {
    const first = setup([machine({ endedAtMs: START + 2 * MINUTE_MS })]);
    await chargeMachines(first.charging, START + 3 * MINUTE_MS);
    const settled = first.taken.map((t) => t.id);

    const second = setup([machine({ startedAtMs: START + 60 * MINUTE_MS })]);
    await chargeMachines(second.charging, START + 62 * MINUTE_MS);

    expect(second.taken.map((t) => t.id).filter((id) => settled.includes(id))).toEqual([]);
    expect(second.taken).toHaveLength(2);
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

  it('names the project and the opener once for all the minutes it charged', async () => {
    const { charging } = setup([machine({ projectId: 'proj-1', createdBy: 'user-1' })]);
    const seen: unknown[] = [];

    await chargeMachines({ ...charging, tag: async (requestIds, meta) => void seen.push({ requestIds, meta }) }, START + 2 * MINUTE_MS);

    expect(seen).toEqual([{ requestIds: ['machine:s1:1000:0', 'machine:s1:1000:1'], meta: { projectId: 'proj-1', spentBy: 'user-1' } }]);
  });
});
