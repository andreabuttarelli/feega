import { MachineSize, SHAPE_OF } from '$lib/machine-rates';
import { AGENT37_DISK_GB } from './limits';
import { ProviderKind } from './provider';

export const WORST_CASE_CPU_SHARE = 1;

const MS_PER_HOUR = 3_600_000;
const MIN_BILLED_MS = 60_000;
const SNAPSHOT_MICROS_PER_GB_MONTH = 80_000;
const BYTES_PER_GB = 1_000_000_000;
const DAYS_PER_MONTH = 30;

enum CpuBasis {
  Active = 'active',
  Provisioned = 'provisioned'
}

type Rate = { cpuBasis: CpuBasis; cpuMicrosPerVcpuHour: number; wallMicrosPerGbHour: number; diskMicrosPerHour: number };

const HOURS_PER_BILLING_MONTH = 730;
const AGENT37_VM_MULTIPLIER = 2.5;
const AGENT37_VCPU_MICROS_PER_MONTH = 800_000;
const AGENT37_GB_MICROS_PER_MONTH = 700_000;
const AGENT37_DISK_MICROS_PER_GB_MONTH = 80_000;

export const RATES: Record<ProviderKind, Rate> = {
  [ProviderKind.Vercel]: { cpuBasis: CpuBasis.Active, cpuMicrosPerVcpuHour: 128_000, wallMicrosPerGbHour: 21_200, diskMicrosPerHour: 0 },
  [ProviderKind.Agent37]: {
    cpuBasis: CpuBasis.Provisioned,
    cpuMicrosPerVcpuHour: (AGENT37_VCPU_MICROS_PER_MONTH * AGENT37_VM_MULTIPLIER) / HOURS_PER_BILLING_MONTH,
    wallMicrosPerGbHour: (AGENT37_GB_MICROS_PER_MONTH * AGENT37_VM_MULTIPLIER) / HOURS_PER_BILLING_MONTH,
    diskMicrosPerHour: (AGENT37_DISK_GB * AGENT37_DISK_MICROS_PER_GB_MONTH) / HOURS_PER_BILLING_MONTH
  }
};

export type Booking = { micros: number; worstCase: boolean };

type Measured = { durationMs: number | null; activeCpuMs: number | null; deadlineWallMs: number | null };

const wallMicros = (wallMs: number, rate: Rate, size: MachineSize) => (Math.max(wallMs, MIN_BILLED_MS) / MS_PER_HOUR) * (SHAPE_OF[size].memory * rate.wallMicrosPerGbHour + rate.diskMicrosPerHour);

const cpuMicros = (cpuMs: number, rate: Rate) => (cpuMs / MS_PER_HOUR) * rate.cpuMicrosPerVcpuHour;

const cpuMsOf = (rate: Rate, wallMs: number, activeMs: number, size: MachineSize) => (rate.cpuBasis === CpuBasis.Provisioned ? wallMs * SHAPE_OF[size].cpu : activeMs);

export const hourMicros = (kind: ProviderKind, cpuShare: number, size = MachineSize.TwoCpuFourGb): number =>
  Math.round(wallMicros(MS_PER_HOUR, RATES[kind], size) + cpuMicros(cpuMsOf(RATES[kind], MS_PER_HOUR, MS_PER_HOUR * SHAPE_OF[size].cpu * cpuShare, size), RATES[kind]));

export function bookSession({ durationMs, activeCpuMs, deadlineWallMs }: Measured, kind: ProviderKind = ProviderKind.Vercel, size = MachineSize.TwoCpuFourGb): Booking {
  const wallMs = durationMs ?? deadlineWallMs;
  if (wallMs === null) {
    return { micros: 0, worstCase: true };
  }

  const rate = RATES[kind];
  const worstCase = durationMs === null || (rate.cpuBasis === CpuBasis.Active && activeCpuMs === null);
  const activeMs = activeCpuMs ?? wallMs * SHAPE_OF[size].cpu * WORST_CASE_CPU_SHARE;

  return { micros: Math.round(wallMicros(wallMs, rate, size) + cpuMicros(cpuMsOf(rate, wallMs, activeMs, size), rate)), worstCase };
}

export function runningCost({ startedAtMs, provider, size }: { startedAtMs: number; provider: ProviderKind; size?: MachineSize }, nowMs: number): number {
  return bookSession({ durationMs: null, activeCpuMs: null, deadlineWallMs: Math.max(0, nowMs - startedAtMs) }, provider, size).micros;
}

export function snapshotMicrosPerMonth(bytes: number): number {
  return Math.round((bytes / BYTES_PER_GB) * SNAPSHOT_MICROS_PER_GB_MONTH);
}

export function snapshotMicrosPerDay(bytes: number | null): number {
  if (!bytes) {
    return 0;
  }

  return Math.round(((bytes / BYTES_PER_GB) * SNAPSHOT_MICROS_PER_GB_MONTH) / DAYS_PER_MONTH);
}
