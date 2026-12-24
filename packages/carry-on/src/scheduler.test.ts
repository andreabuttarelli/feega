import { describe, expect, it } from 'vitest';
import { BUSY_RETRY_MS, FAILURE_RETRY_MS, PAUSE_MS, carryScheduler, type SchedulerPorts } from './scheduler';

type Timer = { at: number; fn: () => void };

function clock() {
  let now = 0;
  let timers: Timer[] = [];
  const runs: { signal: AbortSignal; finish: () => void; fail: () => void }[] = [];
  const state = { busy: false };
  const ports: SchedulerPorts = {
    setTimer: (fn, ms) => {
      const timer = { at: now + ms, fn };
      timers.push(timer);

      return timer;
    },
    clearTimer: (handle) => {
      timers = timers.filter((timer) => timer !== handle);
    },
    busy: () => state.busy,
    run: (signal) =>
      new Promise<void>((resolve, reject) => {
        runs.push({ signal, finish: resolve, fail: () => reject(new Error('git failed')) });
        signal.addEventListener('abort', () => resolve());
      })
  };
  const advance = async (ms: number) => {
    const until = now + ms;
    for (;;) {
      const next = timers.filter((timer) => timer.at <= until).sort((a, b) => a.at - b.at)[0];
      if (!next) {
        break;
      }
      timers = timers.filter((timer) => timer !== next);
      now = next.at;
      next.fn();
      await Promise.resolve();
    }
    now = until;
    await Promise.resolve();
  };

  return { ports, runs, state, advance };
}

describe('when a snapshot may run', () => {
  it('waits for a pause after the last change, and not before', async () => {
    const { ports, runs, advance } = clock();
    const scheduler = carryScheduler(ports);

    scheduler.changed();
    await advance(PAUSE_MS - 1);
    expect(runs).toHaveLength(0);

    await advance(1);
    expect(runs).toHaveLength(1);
  });

  it('starts the wait again at every change, so a steady stream of edits never snapshots', async () => {
    const { ports, runs, advance } = clock();
    const scheduler = carryScheduler(ports);

    for (let at = 0; at < 10; at++) {
      scheduler.changed();
      await advance(PAUSE_MS - 1);
    }

    expect(runs).toHaveLength(0);
  });

  it('runs one at a time', async () => {
    const { ports, runs, advance } = clock();
    const scheduler = carryScheduler(ports);
    scheduler.changed();
    await advance(PAUSE_MS);

    await advance(PAUSE_MS * 10);

    expect(runs).toHaveLength(1);
    expect(scheduler.running()).toBe(true);
  });

  it('drops the running one when a new change is due, and runs again after the pause', async () => {
    const { ports, runs, advance } = clock();
    const scheduler = carryScheduler(ports);
    scheduler.changed();
    await advance(PAUSE_MS);

    scheduler.changed();

    expect(runs[0].signal.aborted).toBe(true);
    await advance(PAUSE_MS - 1);
    expect(runs).toHaveLength(1);
    await advance(1);
    expect(runs).toHaveLength(2);
    expect(runs[1].signal.aborted).toBe(false);
  });

  it('does not run while git is busy, and tries again later', async () => {
    const { ports, runs, state, advance } = clock();
    const scheduler = carryScheduler(ports);
    state.busy = true;
    scheduler.changed();

    await advance(PAUSE_MS);
    expect(runs).toHaveLength(0);

    state.busy = false;
    await advance(BUSY_RETRY_MS);
    expect(runs).toHaveLength(1);
  });

  it('survives a failed snapshot and tries again later, not at once', async () => {
    const { ports, runs, advance } = clock();
    const scheduler = carryScheduler(ports);
    scheduler.changed();
    await advance(PAUSE_MS);

    runs[0].fail();
    await advance(1);
    expect(scheduler.running()).toBe(false);
    await advance(FAILURE_RETRY_MS - 2);
    expect(runs).toHaveLength(1);
    await advance(2);
    expect(runs).toHaveLength(2);
  });

  it('goes quiet when the run ends with nothing new', async () => {
    const { ports, runs, advance } = clock();
    const scheduler = carryScheduler(ports);
    scheduler.changed();
    await advance(PAUSE_MS);

    runs[0].finish();
    await advance(PAUSE_MS * 10);

    expect(runs).toHaveLength(1);
    expect(scheduler.running()).toBe(false);
  });

  it('runs right away on close, unless git is busy', async () => {
    const { ports, runs, state, advance } = clock();
    const scheduler = carryScheduler(ports);
    scheduler.changed();

    scheduler.flush();
    await advance(0);
    expect(runs).toHaveLength(1);

    runs[0].finish();
    await advance(1);
    state.busy = true;
    scheduler.changed();
    scheduler.flush();
    await advance(0);
    expect(runs).toHaveLength(1);
  });

  it('stops for good: no timer, no run, the running one dropped', async () => {
    const { ports, runs, advance } = clock();
    const scheduler = carryScheduler(ports);
    scheduler.changed();
    await advance(PAUSE_MS);

    scheduler.stop();
    scheduler.changed();
    await advance(PAUSE_MS * 10);

    expect(runs[0].signal.aborted).toBe(true);
    expect(runs).toHaveLength(1);
  });
});
