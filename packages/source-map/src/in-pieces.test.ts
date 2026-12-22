import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inPieces, whole } from './in-pieces.js';

const STEPS = 20;

function* count(): Generator<undefined, number> {
  for (let i = 0; i < STEPS; i++) {
    yield;
  }

  return STEPS;
}

describe('long work done in pieces', () => {
  let clock = 0;
  const win = { performance: { now: () => (clock += 1) }, setTimeout: (run: () => void) => setTimeout(run, 0) } as unknown as Window;

  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('lets the page breathe between two pieces, and gives the whole answer once', () => {
    const answers: number[] = [];

    inPieces(win, count, (one: number) => answers.push(one))();
    expect(answers).toEqual([]);

    vi.runAllTimers();
    expect(answers).toEqual([whole(count())]);
  });

  it('answers a request that came meanwhile with one more read, not one each', () => {
    const answers: number[] = [];
    const ask = inPieces(win, count, (one: number) => answers.push(one));

    ask();
    ask();
    ask();
    vi.runAllTimers();
    expect(answers).toHaveLength(2);

    ask();
    vi.runAllTimers();
    expect(answers).toHaveLength(3);
  });
});
