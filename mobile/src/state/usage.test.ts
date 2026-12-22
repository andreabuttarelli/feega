import { describe, expect, it } from 'vitest';
import { Tone, compactTokens, contextRows, numberShown, toneOf, usedPercent } from './usage';

describe('the context meter', () => {
  it('rounds the share used', () => {
    expect(usedPercent({ used: 42_500, size: 200_000 })).toBe(21);
  });

  it('never goes past a hundred, and has no share without a size', () => {
    expect(usedPercent({ used: 300, size: 200 })).toBe(100);
    expect(usedPercent({ used: 5, size: 0 })).toBe(0);
  });

  it('warns from seventy percent and alarms from ninety', () => {
    expect([10, 69, 70, 89, 90, 100].map((percent) => toneOf(percent))).toEqual([Tone.Ok, Tone.Ok, Tone.Warn, Tone.Warn, Tone.Danger, Tone.Danger]);
  });

  it('writes tokens short', () => {
    expect([512, 1500, 42_500, 1_000_000, 1_250_000].map(compactTokens)).toEqual(['512', '1.5K', '42.5K', '1M', '1.3M']);
  });

  it('splits the window into used and free space', () => {
    expect(contextRows({ used: 50_000, size: 200_000 })).toEqual([
      { name: 'Used', tokens: 50_000, percent: 25 },
      { name: 'Free space', tokens: 150_000, percent: 75 }
    ]);
  });

  it('shows no free space when the window is full', () => {
    expect(contextRows({ used: 200_000, size: 200_000 }).at(-1)).toEqual({ name: 'Free space', tokens: 0, percent: 0 });
  });
});

describe('the number beside the ring', () => {
  it('appears only from seventy percent', () => {
    expect([6, 69, 70, 95].map(numberShown)).toEqual([false, false, true, true]);
  });
});
