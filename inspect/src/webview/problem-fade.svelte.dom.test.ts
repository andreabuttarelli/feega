import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NOTICE_FADE_MS } from './notice-fade';
import { problemFading, type Problem } from './problem-fade.svelte';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function clearedAfter(problem: Problem): boolean {
  let cleared = 0;
  const stop = $effect.root(() => {
    problemFading({ problem: () => problem, clear: () => cleared++, project: () => 'site' });
  });
  flushSync();
  cleared = 0;
  vi.advanceTimersByTime(NOTICE_FADE_MS);
  stop();

  return cleared > 0;
}

it('a refused change goes away by itself', () => {
  expect(clearedAfter({ text: 'This change could not be saved', fades: true })).toBe(true);
});

it('a message with something to do stays', () => {
  expect(clearedAfter({ text: 'Install dependencies and restart the dev server' })).toBe(false);
});
