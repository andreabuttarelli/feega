import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STILL_MS, beforeEdit } from './before-edit';

describe('the picture taken before an edit', () => {
  const taken: string[] = [];
  let next!: ReturnType<typeof beforeEdit>;

  beforeEach(() => {
    vi.useFakeTimers();
    taken.length = 0;
    next = beforeEdit();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('waits while the person clicks around, and takes only the last one once they stop', () => {
    for (const name of ['a', 'b', 'c']) {
      next.want(() => taken.push(name));
      vi.advanceTimersByTime(STILL_MS - 100);
    }
    expect(taken).toEqual([]);

    vi.advanceTimersByTime(STILL_MS);
    expect(taken).toEqual(['c']);
  });

  it('waits longer while the pointer moves', () => {
    next.want(() => taken.push('a'));

    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(STILL_MS / 2);
      next.stir();
    }
    expect(taken).toEqual([]);
  });

  it('takes it at once, a single time, when an edit is about to start', () => {
    next.want(() => taken.push('a'));

    next.now();
    next.now();
    vi.advanceTimersByTime(STILL_MS * 2);

    expect(taken).toEqual(['a']);
  });

  it('forgets it when nothing is selected any more', () => {
    const forget = next.want(() => taken.push('a'));

    forget();
    next.now();
    vi.advanceTimersByTime(STILL_MS * 2);

    expect(taken).toEqual([]);
  });
});
