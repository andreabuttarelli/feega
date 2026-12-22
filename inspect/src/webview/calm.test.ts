import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CALM_MS, calmWatch } from './calm';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('work that waits for the hand', () => {
  it('runs at once when nothing moves', () => {
    const calm = calmWatch();
    const ran = vi.fn();

    calm.run(ran);

    expect(ran).toHaveBeenCalledOnce();
  });

  it('holds everything that lands during a gesture and gives it back in order after it', () => {
    const calm = calmWatch();
    const seen: number[] = [];
    calm.moved();
    calm.run(() => seen.push(1));
    calm.run(() => seen.push(2));

    vi.advanceTimersByTime(CALM_MS - 1);
    calm.moved();
    vi.advanceTimersByTime(CALM_MS - 1);
    expect(seen).toEqual([]);

    vi.advanceTimersByTime(100);
    expect(seen).toEqual([1, 2]);
  });

  it('gives back one slice at a time, and stops as soon as the hand moves again', () => {
    let clock = 0;
    const calm = calmWatch({ now: () => clock });
    const seen: number[] = [];
    calm.moved();
    [1, 2, 3].forEach((n) => calm.run(() => (seen.push(n), (clock += 5), n === 2 && calm.moved())));

    vi.advanceTimersByTime(CALM_MS);
    expect(seen).toEqual([1]);
    vi.advanceTimersByTime(20);
    expect(seen).toEqual([1, 2]);
    vi.advanceTimersByTime(CALM_MS - 20);
    expect(seen).toEqual([1, 2]);
  });

  it('keeps the order when new work lands while the queue is still being given back', () => {
    let clock = 0;
    const calm = calmWatch({ now: () => clock });
    const seen: number[] = [];
    calm.moved();
    [1, 2].forEach((n) => calm.run(() => (seen.push(n), (clock += 5))));
    vi.advanceTimersByTime(CALM_MS);

    calm.run(() => seen.push(3));
    vi.advanceTimersByTime(100);

    expect(seen).toEqual([1, 2, 3]);
  });

  it('goes on after a piece of work that throws', () => {
    const calm = calmWatch({ failed: () => undefined });
    const ran = vi.fn();
    calm.moved();
    calm.run(() => {
      throw new Error('boom');
    });
    calm.run(ran);

    vi.advanceTimersByTime(CALM_MS + 100);

    expect(ran).toHaveBeenCalledOnce();
  });

  it('tells who listens when the hand starts and when it stops', () => {
    const calm = calmWatch();
    const heard: boolean[] = [];
    calm.watch((moving) => heard.push(moving));

    calm.moved();
    calm.moved();
    vi.advanceTimersByTime(CALM_MS);

    expect(heard).toEqual([true, false]);
  });

  it('goes on with the work that waits when a watcher fails', () => {
    vi.useFakeTimers();
    const failed = vi.fn();
    const calm = calmWatch({ now: () => 0, failed });
    const work = vi.fn();
    calm.watch((moving) => {
      if (!moving) {
        throw new Error('the canvas is gone');
      }
    });

    calm.moved();
    calm.run(work);
    vi.advanceTimersByTime(CALM_MS + 50);

    expect(work).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
