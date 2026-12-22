export enum MachineProvider {
  Vercel = 'vercel',
  Agent37 = 'agent37'
}

export enum MachineSize {
  TwoCpuFourGb = '2vcpu-4gb'
}

export const CREDITS_PER_HOUR: Record<MachineProvider, Record<MachineSize, number>> = {
  [MachineProvider.Vercel]: { [MachineSize.TwoCpuFourGb]: 16 },
  [MachineProvider.Agent37]: { [MachineSize.TwoCpuFourGb]: 5 }
};

const MILLICREDITS_PER_CREDIT = 1000;
const MINUTES_PER_HOUR = 60;
export const MINUTE_MS = 60_000;

export const millicreditsPerMinute = (provider: MachineProvider, size: MachineSize): number =>
  Math.round((CREDITS_PER_HOUR[provider][size] * MILLICREDITS_PER_CREDIT) / MINUTES_PER_HOUR);

export const wholeMinutes = (fromMs: number, toMs: number): number => Math.max(0, Math.floor((toMs - fromMs) / MINUTE_MS));
