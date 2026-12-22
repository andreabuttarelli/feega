import { MachineProvider, MachineSize, millicreditsPerMinute, wholeMinutes } from '$lib/machine-rates';

export type RunningMachine = { id: string; orgId: string; provider: MachineProvider; startedAtMs: number; chargedMinutes: number };

export type Charging = {
  running: () => Promise<RunningMachine[]>;
  markCharged: (id: string, minutes: number) => Promise<void>;
  reserve: (requestId: string, orgId: string) => Promise<boolean>;
  settle: (requestId: string, millicredits: number) => Promise<void>;
  level?: (orgId: string) => Promise<{ left: number; total: number }>;
  note: (event: string, fields: Record<string, unknown>) => void;
};

export type Charged = { minutes: number; exhausted: string[] };

const MAX_MINUTES_PER_TICK = 120;

export enum Warning {
  Low20 = 'low_20',
  Low5 = 'low_5'
}

const WARNING_SHARES: { share: number; warning: Warning }[] = [
  { share: 0.05, warning: Warning.Low5 },
  { share: 0.2, warning: Warning.Low20 }
];

export function warningOf(left: number, total: number): Warning | null {
  if (total <= 0) {
    return null;
  }

  return WARNING_SHARES.find(({ share }) => left <= total * share)?.warning ?? null;
}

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

    const level = await charging.level?.(machine.orgId);
    const warning = level ? warningOf(level.left, level.total) : null;
    if (warning) {
      charging.note('credits_warning', { orgId: machine.orgId, warning, left: level?.left });
    }

    if (done.empty) {
      out.exhausted.push(machine.orgId);
    }
  }

  return out;
}
