import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOTICE_FADE_MS, noticeFade } from './notice-fade';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('noticeFade', () => {
  it('fades after the delay', () => {
    const gone = vi.fn();
    noticeFade(gone).start();
    vi.advanceTimersByTime(NOTICE_FADE_MS - 1);

    expect(gone).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);

    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('restarts when a new notice comes', () => {
    const gone = vi.fn();
    const fade = noticeFade(gone);
    fade.start();
    vi.advanceTimersByTime(NOTICE_FADE_MS - 1000);
    fade.start();
    vi.advanceTimersByTime(NOTICE_FADE_MS - 1);

    expect(gone).not.toHaveBeenCalled();
  });

  it('waits while held and counts again after release', () => {
    const gone = vi.fn();
    const fade = noticeFade(gone);
    fade.start();
    fade.hold();
    vi.advanceTimersByTime(NOTICE_FADE_MS * 3);

    expect(gone).not.toHaveBeenCalled();

    fade.release();
    vi.advanceTimersByTime(NOTICE_FADE_MS);

    expect(gone).toHaveBeenCalledTimes(1);
  });

  it('stays quiet after stop, and release does not revive it', () => {
    const gone = vi.fn();
    const fade = noticeFade(gone);
    fade.start();
    fade.hold();
    fade.stop();
    fade.release();
    vi.advanceTimersByTime(NOTICE_FADE_MS * 2);

    expect(gone).not.toHaveBeenCalled();
  });

  it('a notice that arrives while held starts only on release', () => {
    const gone = vi.fn();
    const fade = noticeFade(gone);
    fade.hold();
    fade.start();
    vi.advanceTimersByTime(NOTICE_FADE_MS * 2);

    expect(gone).not.toHaveBeenCalled();

    fade.release();
    vi.advanceTimersByTime(NOTICE_FADE_MS);

    expect(gone).toHaveBeenCalledTimes(1);
  });
});
