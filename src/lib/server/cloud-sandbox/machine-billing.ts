import { MachineProvider, MachineSize, millicreditsPerMinute, wholeMinutes } from '$lib/machine-rates';

export type RunningMachine = { id: string; orgId: string; provider: MachineProvider; startedAtMs: number; chargedMinutes: number };

export type Charging = {
  running: () => Promise<RunningMachine[]>;
  markCharged: (id: string, minutes: number) => Promise<void>;
  reserve: (requestId: string, orgId: string) => Promise<boolean>;
  settle: (requestId: string, millicredits: number) => Promise<void>;
  note: (event: string, fields: Record<string, unknown>) => void;
};

export type Charged = { minutes: number; exhausted: string[] };

const MAX_MINUTES_PER_TICK = 120;

const requestOf = (id: string, minute: number) => `machine:${id}:${minute}`;

async function chargeOne(charging: Charging, machine: RunningMachine, nowMs: number): Promise<{ minutes: number; empty: boolean }> {
  const owed = Math.min(wholeMinutes(machine.startedAtMs, nowMs) - machine.chargedMinutes, MAX_MINUTES_PER_TICK);
  const price = millicreditsPerMinute(machine.provider, MachineSize.TwoCpuFourGb);
  let paid = machine.chargedMinutes;

  for (let minute = machine.chargedMinutes; minute < machine.chargedMinutes + owed; minute += 1) {
    const requestId = requestOf(machine.id, minute);
    if (!(await charging.reserve(requestId, machine.orgId))) {
      return { minutes: paid - machine.chargedMinutes, empty: true };
    }

    await charging.settle(requestId, price);
    paid = minute + 1;
    await charging.markCharged(machine.id, paid);
  }

  return { minutes: paid - machine.chargedMinutes, empty: false };
}

export async function chargeMachines(charging: Charging, nowMs: number): Promise<Charged> {
  const out: Charged = { minutes: 0, exhausted: [] };

  for (const machine of await charging.running()) {
    if (out.exhausted.includes(machine.orgId)) {
      continue;
    }

    const done = await chargeOne(charging, machine, nowMs);
    out.minutes += done.minutes;
    charging.note('machine_charged', { sandboxId: machine.id, provider: machine.provider, minutes: done.minutes });

    if (done.empty) {
      out.exhausted.push(machine.orgId);
    }
  }

  return out;
}
