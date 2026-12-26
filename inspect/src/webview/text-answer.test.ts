import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TEXT_ANSWER_MS, textAnswer } from './text-answer';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('reports a text that nobody answered', () => {
  const lost = vi.fn();
  const answer = textAnswer(lost);
  answer.sent('src/A.svelte:3:1');
  vi.advanceTimersByTime(TEXT_ANSWER_MS);

  expect(lost).toHaveBeenCalledWith('src/A.svelte:3:1');
});

it('stays quiet once the host answered', () => {
  const lost = vi.fn();
  const answer = textAnswer(lost);
  answer.sent('src/A.svelte:3:1');
  answer.answered();
  vi.advanceTimersByTime(TEXT_ANSWER_MS * 2);

  expect(lost).not.toHaveBeenCalled();
});

it('waits for the last text sent', () => {
  const lost = vi.fn();
  const answer = textAnswer(lost);
  answer.sent('first');
  vi.advanceTimersByTime(TEXT_ANSWER_MS - 1);
  answer.sent('second');
  vi.advanceTimersByTime(TEXT_ANSWER_MS);

  expect(lost).toHaveBeenCalledTimes(1);
  expect(lost).toHaveBeenCalledWith('second');
});
