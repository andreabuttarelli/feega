import { describe, expect, it } from 'vitest';
import { Tone, toneOf } from './context-usage';

describe('the context meter tone', () => {
  it.each([
    [0, Tone.Ok],
    [69, Tone.Ok],
    [70, Tone.Warn],
    [89, Tone.Warn],
    [90, Tone.Danger],
    [100, Tone.Danger]
  ])('paints %i%% as %s', (percent, tone) => {
    expect(toneOf(percent).tone).toBe(tone);
  });
});
