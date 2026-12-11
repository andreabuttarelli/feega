import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOVER_GRACE_MS, hoverGrace } from './hover-grace';

afterEach(() => vi.useRealTimers());

describe('hoverGrace', () => {
  it('names the thing the pointer entered at once', () => {
    const seen: (string | null)[] = [];
    const hover = hoverGrace((now) => seen.push(now));

    hover.enter('/a');

    expect(seen).toEqual(['/a']);
  });

  it('lets go only after a short grace', () => {
    vi.useFakeTimers();
    const seen: (string | null)[] = [];
    const hover = hoverGrace((now) => seen.push(now));
    hover.enter('/a');

    hover.leave();
    vi.advanceTimersByTime(HOVER_GRACE_MS - 1);
    expect(seen).toEqual(['/a']);
    vi.advanceTimersByTime(1);

    expect(seen).toEqual(['/a', null]);
  });

  it('keeps the hover when the pointer comes back in time', () => {
    vi.useFakeTimers();
    const seen: (string | null)[] = [];
    const hover = hoverGrace((now) => seen.push(now));
    hover.enter('/a');

    hover.leave();
    hover.enter('/a');
    vi.advanceTimersByTime(HOVER_GRACE_MS * 2);

    expect(seen).toEqual(['/a', '/a']);
  });
});
