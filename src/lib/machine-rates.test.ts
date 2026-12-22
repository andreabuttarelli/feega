import { describe, expect, it } from 'vitest';
import { MachineProvider, MachineSize, MINUTE_MS, machineProviderOf, millicreditsPerMinute, wholeMinutes } from './machine-rates';

describe('machine rates', () => {
  it('charges a Vercel hour of 2 vCPU 4 GB at 20 credits', () => {
    expect(millicreditsPerMinute(MachineProvider.Vercel, MachineSize.TwoCpuFourGb) * 60).toBeCloseTo(20_000, -2);
  });

  it('charges an Agent37 hour at 5 credits', () => {
    expect(millicreditsPerMinute(MachineProvider.Agent37, MachineSize.TwoCpuFourGb) * 60).toBeCloseTo(5_000, -2);
  });

  it('reads the provider a row names, and nothing else', () => {
    expect(machineProviderOf('agent37')).toBe(MachineProvider.Agent37);
    expect(machineProviderOf('vercel')).toBe(MachineProvider.Vercel);
    expect(machineProviderOf('other')).toBeNull();
  });

  it('counts only whole minutes, never a negative span', () => {
    expect(wholeMinutes(0, MINUTE_MS * 3 + 59_000)).toBe(3);
    expect(wholeMinutes(MINUTE_MS, 0)).toBe(0);
  });
});
