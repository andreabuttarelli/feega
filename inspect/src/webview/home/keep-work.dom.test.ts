import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./stage-picture', () => ({ stageSpots: () => [{}] }));

import { keepWork, workFlushed } from './keep-work';

afterEach(() => vi.useRealTimers());

it('keeps the picture of the work where the browser has no idle callback', () => {
  vi.useFakeTimers();
  vi.stubGlobal('requestIdleCallback', undefined);
  const keepStage = vi.fn();
  const { changed } = keepWork({ ready: () => true, now: () => ({}) as never, send: () => undefined, stage: () => 'home', settle: async () => undefined, bridge: { onFlush: () => undefined, flushed: () => undefined, keepStage } as never });

  changed();
  vi.advanceTimersByTime(2000);

  expect(keepStage).toHaveBeenCalledOnce();
});

describe('asked to save before the page goes', () => {
  const asked = () => {
    const steps: string[] = [];
    let flush = () => undefined as void;
    const bridge = { onFlush: (handle: () => void) => void (flush = handle), flushed: () => void steps.push('flushed'), keepStage: () => undefined };
    keepWork({ ready: () => true, now: () => ({}) as never, send: () => void steps.push('sent'), stage: () => 'home', settle: async () => void steps.push('text ended'), bridge });

    return { steps, flush: () => flush() };
  };

  it('ends the text being typed first, and answers only once the work is stored', async () => {
    const { steps, flush } = asked();
    flush();
    await vi.waitFor(() => expect(steps).toEqual(['text ended', 'sent']));

    workFlushed();
    await vi.waitFor(() => expect(steps).toEqual(['text ended', 'sent', 'flushed']));
  });
});
