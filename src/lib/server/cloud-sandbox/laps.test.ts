import { describe, expect, it } from 'vitest';
import { laps } from './laps';

function fakeClock(start = 100) {
  let now = start;

  return {
    now: () => now,
    tick: (ms: number) => {
      now += ms;
    }
  };
}

describe('laps', () => {
  it('measures sequential marks and total elapsed milliseconds', () => {
    const clock = fakeClock(1000);
    const timer = laps(clock.now);

    clock.tick(12);
    timer.mark('claimMs');
    clock.tick(35);
    timer.mark('shareMs');
    clock.tick(8);

    expect(timer.report()).toEqual({ claimMs: 12, shareMs: 35, totalMs: 55 });
  });

  it('measures overlapping spans independently', async () => {
    const clock = fakeClock(0);
    const timer = laps(clock.now);

    const out = await timer.span('machineMs', async () => {
      clock.tick(40);
      await timer.span('shareMs', async () => {
        clock.tick(15);
      });
      clock.tick(5);

      return 'ready';
    });

    expect(out).toBe('ready');
    expect(timer.report()).toEqual({ shareMs: 15, machineMs: 60, totalMs: 60 });
  });

  it('records duration even when a span rejects', async () => {
    const clock = fakeClock(0);
    const timer = laps(clock.now);

    await expect(
      timer.span('shareMs', async () => {
        clock.tick(25);
        throw new Error('boom');
      })
    ).rejects.toThrow('boom');

    expect(timer.report()).toEqual({ shareMs: 25, totalMs: 25 });
  });

  it('accumulates repeated spans and added durations', async () => {
    const clock = fakeClock(0);
    const timer = laps(clock.now);

    await timer.span('envMs', async () => {
      clock.tick(10);
    });
    await timer.span('envMs', async () => {
      clock.tick(15);
    });
    timer.add('credentialWriteMs', 0);

    expect(timer.report()).toEqual({ envMs: 25, credentialWriteMs: 0, totalMs: 25 });
  });

  it('never reports negative durations when clock moves backward', () => {
    const clock = fakeClock(50);
    const timer = laps(clock.now);

    clock.tick(-20);
    timer.mark('claimMs');

    expect(timer.report()).toEqual({ claimMs: 0, totalMs: 0 });
  });
});
