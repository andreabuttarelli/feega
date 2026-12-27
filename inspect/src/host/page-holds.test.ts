import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HOLD_LIMIT_MS, pageHolds } from './page-holds';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const watched = (wait: Promise<void>) => {
  const seen = { done: false };
  void wait.then(() => (seen.done = true));
  return seen;
};

it('holds a page until its turn is freed', async () => {
  const holds = pageHolds();
  const page = watched(holds.wait(2));
  holds.free(1);
  await vi.advanceTimersByTimeAsync(10);
  expect(page.done).toBe(false);

  holds.free(2);
  await vi.advanceTimersByTimeAsync(0);
  expect(page.done).toBe(true);
});

it('never holds a page that asks after its turn was freed', async () => {
  const holds = pageHolds();
  holds.free(3);
  const page = watched(holds.wait(3));
  await vi.advanceTimersByTimeAsync(0);

  expect(page.done).toBe(true);
});

it('lets the page go when nobody frees it, or the turn is not a number', async () => {
  const holds = pageHolds();
  const page = watched(holds.wait(1));
  const odd = watched(holds.wait(Number.NaN));
  await vi.advanceTimersByTimeAsync(0);
  expect(odd.done).toBe(true);
  await vi.advanceTimersByTimeAsync(HOLD_LIMIT_MS);

  expect(page.done).toBe(true);
});
