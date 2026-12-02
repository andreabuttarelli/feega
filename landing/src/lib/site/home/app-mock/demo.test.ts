import { describe, expect, it } from 'vitest';
import { Act, DEMO_STEPS, type DemoStep } from './model';
import { IDLE_RESUME_MS, canPlay, play } from './demo';

const steps: DemoStep[] = [
  { target: 'a', act: Act.Click, holdMs: 10 },
  { target: 'b', act: Act.Type, value: 'x', holdMs: 20 },
  { target: 'c', act: Act.Click, holdMs: 30 }
];

function harness(stopAfterSteps: number) {
  const log: string[] = [];
  let done = 0;
  return {
    log,
    deps: {
      glide: async (s: DemoStep) => void log.push(`glide ${s.target}`),
      perform: async (s: DemoStep) => void (log.push(`do ${s.target}`), done++),
      sleep: async (ms: number) => void log.push(`wait ${ms}`),
      reset: () => void log.push('reset')
    },
    stopped: () => done >= stopAfterSteps
  };
}

describe('the demo runner', () => {
  it('glides, acts and holds one step after the other', async () => {
    const h = harness(2);
    await play(steps, h.deps, h.stopped);
    expect(h.log).toEqual(['reset', 'glide a', 'do a', 'wait 10', 'glide b', 'do b', 'wait 20']);
  });

  it('loops back to the first step and resets', async () => {
    const h = harness(4);
    await play(steps, h.deps, h.stopped);
    expect(h.log.filter((l) => l === 'reset')).toHaveLength(2);
    expect(h.log.filter((l) => l.startsWith('do'))).toEqual(['do a', 'do b', 'do c', 'do a']);
  });

  it('does nothing when it is already told to stop', async () => {
    const h = harness(0);
    await play(steps, h.deps, () => true);
    expect(h.log).toEqual([]);
  });
});

describe('when the demo may play', () => {
  const ok = { reducedMotion: false, visible: true, idleMs: IDLE_RESUME_MS, wide: true };

  it('plays when visible and idle', () => {
    expect(canPlay(ok)).toBe(true);
  });

  it('never plays with reduced motion', () => {
    expect(canPlay({ ...ok, reducedMotion: true })).toBe(false);
  });

  it('waits out of the viewport', () => {
    expect(canPlay({ ...ok, visible: false })).toBe(false);
  });

  it('waits until the visitor has been idle long enough', () => {
    expect(canPlay({ ...ok, idleMs: IDLE_RESUME_MS - 1 })).toBe(false);
  });

  it('skips narrow phone layouts', () => {
    expect(canPlay({ ...ok, wide: false })).toBe(false);
  });
});

describe('the script', () => {
  it('has a positive hold on every step', () => {
    expect(DEMO_STEPS.every((s) => s.holdMs >= 1500 && s.holdMs <= 2500)).toBe(true);
  });
});
