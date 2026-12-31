export enum MachineProvider {
  Vercel = 'vercel',
  Agent37 = 'agent37'
}

export enum MachineSize {
  TwoCpuFourGb = '2vcpu-4gb',
  FourCpuEightGb = '4vcpu-8gb',
  FourCpuSixteenGb = '4vcpu-16gb'
}

export type Shape = { cpu: number; memory: number };

export const SHAPE_OF: Record<MachineSize, Shape> = {
  [MachineSize.TwoCpuFourGb]: { cpu: 2, memory: 4 },
  [MachineSize.FourCpuEightGb]: { cpu: 4, memory: 8 },
  [MachineSize.FourCpuSixteenGb]: { cpu: 4, memory: 16 }
};

export const CREDITS_PER_HOUR: Record<MachineProvider, Record<MachineSize, number>> = {
  [MachineProvider.Vercel]: { [MachineSize.TwoCpuFourGb]: 20, [MachineSize.FourCpuEightGb]: 40, [MachineSize.FourCpuSixteenGb]: 50 },
  [MachineProvider.Agent37]: { [MachineSize.TwoCpuFourGb]: 5, [MachineSize.FourCpuEightGb]: 10, [MachineSize.FourCpuSixteenGb]: 15 }
};

export const MACHINE_HOUR_CREDITS = CREDITS_PER_HOUR[MachineProvider.Vercel][MachineSize.TwoCpuFourGb];
export const SMALL_EDIT_CREDITS_ABOUT = 2.5;

const MILLICREDITS_PER_CREDIT = 1000;
const MINUTES_PER_HOUR = 60;
export const MINUTE_MS = 60_000;

export const millicreditsPerMinute = (provider: MachineProvider, size: MachineSize): number =>
  Math.round((CREDITS_PER_HOUR[provider][size] * MILLICREDITS_PER_CREDIT) / MINUTES_PER_HOUR);

export const machineSizeOf = (value: unknown): MachineSize => Object.values(MachineSize).find((size) => size === value) ?? MachineSize.TwoCpuFourGb;

export const machineProviderOf = (value: unknown): MachineProvider | null => Object.values(MachineProvider).find((provider) => provider === value) ?? null;

export const wholeMinutes = (fromMs: number, toMs: number): number => Math.max(0, Math.floor((toMs - fromMs) / MINUTE_MS));
