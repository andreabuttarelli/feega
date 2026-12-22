import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pictureLane } from './picture-lane';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const LIMIT_MS = 5000;
const settle = () => vi.advanceTimersByTimeAsync(0);

function setup({ parallel = 1, ranks = {} as Record<string, number>, ready = async () => undefined as void } = {}) {
  const started: string[] = [];
  const answers = new Map<string, (ok: boolean) => void>();
  const missed: string[] = [];
  const lane = pictureLane({ parallel, limitMs: LIMIT_MS, ready, rank: (key) => ranks[key] ?? 0, missed: (key) => missed.push(key), take: (key) => (started.push(key), new Promise((resolve) => answers.set(key, resolve))) });

  return { lane, started, missed, answer: (key: string, ok = true) => (answers.get(key)!(ok), settle()) };
}

describe('pictures of the pages on a board', () => {
  it('takes the nearest one first, whatever the order they were asked in', async () => {
    const { lane, started, answer } = setup({ ranks: { far: 9, near: 1, middle: 5 } });
    ['far', 'near', 'middle'].forEach((key) => void lane.ask(key));
    await settle();

    expect(started).toEqual(['near']);
    await answer('near');
    expect(started).toEqual(['near', 'middle']);
  });

  it('gives the turn to the next page when one does not answer, and says which', async () => {
    const { lane, started, missed } = setup({ ranks: { silent: 0, next: 1 } });
    void lane.ask('silent');
    void lane.ask('next');
    await vi.advanceTimersByTimeAsync(LIMIT_MS);

    expect([started, missed]).toEqual([['silent', 'next'], ['silent']]);
  });

  it('calls a refused picture missed at once, without waiting', async () => {
    const { lane, missed, answer } = setup();
    void lane.ask('refused');
    await settle();
    await answer('refused', false);

    expect(missed).toEqual(['refused']);
  });

  it('never has more than its share in progress', async () => {
    const { lane, started } = setup({ parallel: 2 });
    ['a', 'b', 'c'].forEach((key) => void lane.ask(key));
    await settle();

    expect(started).toEqual(['a', 'b']);
  });

  it('asks once for a page wanted many times while it waits, and again if it changed while being taken', async () => {
    const { lane, started, answer } = setup();
    void lane.ask('a');
    await settle();
    void lane.ask('a');
    void lane.ask('a');
    await settle();
    expect(started).toEqual(['a']);

    await answer('a');
    expect(started).toEqual(['a', 'a']);
  });

  it('starts nothing while the hand moves, and the limit does not run meanwhile', async () => {
    let go = () => undefined as void;
    const { lane, started, missed } = setup({ ready: () => new Promise((resolve) => (go = resolve)) });
    void lane.ask('a');
    await vi.advanceTimersByTimeAsync(LIMIT_MS * 2);
    expect([started, missed]).toEqual([[], []]);

    go();
    await settle();
    expect(started).toEqual(['a']);
  });

  it('tells who asked when its page had its turn', async () => {
    const { lane, answer } = setup();
    const done = vi.fn();
    void lane.ask('a').then(done);
    await settle();
    expect(done).not.toHaveBeenCalled();

    await answer('a');
    expect(done).toHaveBeenCalledOnce();
  });
});
