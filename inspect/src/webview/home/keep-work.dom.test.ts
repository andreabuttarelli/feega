import { afterEach, expect, it, vi } from 'vitest';

vi.mock('./stage-picture', () => ({ stageSpots: () => [{}] }));

import { keepWork } from './keep-work';

afterEach(() => vi.useRealTimers());

it('keeps the picture of the work where the browser has no idle callback', () => {
  vi.useFakeTimers();
  vi.stubGlobal('requestIdleCallback', undefined);
  const keepStage = vi.fn();
  const { changed } = keepWork({ ready: () => true, now: () => ({}) as never, send: () => undefined, stage: () => 'home', bridge: { onFlush: () => undefined, flushed: () => undefined, keepStage } as never });

  changed();
  vi.advanceTimersByTime(2000);

  expect(keepStage).toHaveBeenCalledOnce();
});
