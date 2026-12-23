import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, Stall, stallOf } from './stall-guard';

const at = (silentMs: number, toolRunning = false, restarted = false) => stallOf({ silentMs, toolRunning, restarted }, DEFAULT_LIMITS);

describe('stallOf', () => {
  it('stays quiet for the first minute', () => {
    expect(at(59_000)).toBe(Stall.None);
  });

  it('says still working after a minute and restarts after three', () => {
    expect(at(60_000)).toBe(Stall.Quiet);
    expect(at(180_000)).toBe(Stall.Restart);
  });

  it('gives up after a restart that stayed silent for three minutes', () => {
    expect(at(180_000, false, true)).toBe(Stall.Stuck);
  });

  it('is patient with a tool that is really running', () => {
    expect(at(300_000, true)).toBe(Stall.None);
    expect(at(600_000 + 180_000, true)).toBe(Stall.Restart);
  });
});
