import { describe, expect, it } from 'vitest';
import { MachineProvider, MachineSize, MINUTE_MS, millicreditsPerMinute, wholeMinutes } from './machine-rates';

describe('machine rates', () => {
  it('charges a Vercel hour of 2 vCPU 4 GB at 16 credits', () => {
    expect(millicreditsPerMinute(MachineProvider.Vercel, MachineSize.TwoCpuFourGb) * 60).toBeCloseTo(16_000, -2);
  });

  it('charges an Agent37 hour at 5 credits', () => {
    expect(millicreditsPerMinute(MachineProvider.Agent37, MachineSize.TwoCpuFourGb) * 60).toBeCloseTo(5_000, -2);
  });

  it('counts only whole minutes, never a negative span', () => {
    expect(wholeMinutes(0, MINUTE_MS * 3 + 59_000)).toBe(3);
    expect(wholeMinutes(MINUTE_MS, 0)).toBe(0);
  });
});
