import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { revival } from './revival';
import { StartCause } from './start-cause';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const SECOND = 1000;

function setup() {
  const run = vi.fn();
  return { run, life: revival(run) };
}

function failAndWait(life: ReturnType<typeof revival>, seconds: number) {
  life.failed(StartCause.Exited);
  vi.advanceTimersByTime(seconds * SECOND);
}

describe('bringing the app back', () => {
  it('waits longer at every failed try and never stops trying', () => {
    const { run, life } = setup();

    failAndWait(life, 4);
    expect(run).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(SECOND);
    expect(run).toHaveBeenCalledTimes(1);

    life.starting();
    failAndWait(life, 9);
    expect(run).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SECOND);
    expect(run).toHaveBeenCalledTimes(2);

    for (let tries = 3; tries < 12; tries++) {
      life.starting();
      failAndWait(life, 30);
      expect(run).toHaveBeenCalledTimes(tries);
    }
  });

  it('keeps one try pending however many times it fails', () => {
    const { run, life } = setup();

    life.failed(StartCause.Exited);
    life.failed(StartCause.Exited);
    vi.advanceTimersByTime(60 * SECOND);

    expect(run).toHaveBeenCalledTimes(1);
  });

  it('tries at once when files change, and only then for a code error', () => {
    const { run, life } = setup();

    life.failed(StartCause.Syntax);
    vi.advanceTimersByTime(300 * SECOND);
    expect(run).not.toHaveBeenCalled();

    life.edited();
    vi.advanceTimersByTime(SECOND);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('ignores file changes while a try is running', () => {
    const { run, life } = setup();

    life.failed(StartCause.Syntax);
    life.starting();
    life.edited();
    vi.advanceTimersByTime(60 * SECOND);

    expect(run).not.toHaveBeenCalled();
  });

  it('never installs again after the install was declined', () => {
    const { run, life } = setup();

    life.failed(StartCause.InstallCancelled);
    life.edited();
    life.opened();
    vi.advanceTimersByTime(60 * SECOND);

    expect(run).not.toHaveBeenCalled();
  });

  it('starts an app stopped by hand only when its page is opened again', () => {
    const { run, life } = setup();

    life.halted();
    life.edited();
    vi.advanceTimersByTime(60 * SECOND);
    expect(run).not.toHaveBeenCalled();

    life.opened();
    vi.advanceTimersByTime(0);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('speaks up at once about what trying again cannot fix, later about the rest', () => {
    const { life } = setup();

    expect(life.failed(StartCause.NoScript)).toBe(true);
    life.reset();
    const told = [1, 2, 3].map(() => {
      const tell = life.failed(StartCause.Exited);
      vi.advanceTimersByTime(30 * SECOND);
      life.starting();

      return tell;
    });
    expect(told).toEqual([false, false, true]);
  });
});
