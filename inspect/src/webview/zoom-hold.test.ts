import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QUIET_MS, REDRAW_MS, RENEW_MS, zoomHold } from './zoom-hold';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const watched = () => {
  const log: string[] = [];
  const turns = new Set<number>();
  const zoom = zoomHold({ hold: (turn) => (log.push('hold'), turns.add(turn)), free: (turn) => log.push(turns.has(turn) ? 'free' : 'free unknown') });
  zoom.seen(0.5, true);

  return { zoom, log };
};

it('holds the pages once for a whole gesture and frees them when it stops', () => {
  const { zoom, log } = watched();
  [0.51, 0.52, 0.53].forEach((scale) => (zoom.seen(scale, true), vi.advanceTimersByTime(8)));
  expect(log).toEqual(['hold']);

  vi.advanceTimersByTime(QUIET_MS);
  expect(log).toEqual(['hold', 'free']);
});

it('leaves the pages alone while the canvas only moves', () => {
  const { zoom, log } = watched();
  [1, 2, 3].forEach(() => zoom.seen(0.5, true));
  vi.advanceTimersByTime(QUIET_MS);

  expect(log).toEqual([]);
});

it('lets the pages redraw during a wide or long zoom, then holds again', () => {
  const { zoom, log } = watched();
  zoom.seen(0.49, true);
  zoom.seen(0.2, true);
  expect(log).toEqual(['hold', 'free']);
  vi.advanceTimersByTime(REDRAW_MS);
  expect(log).toEqual(['hold', 'free', 'hold']);

  for (let ms = 0; ms <= RENEW_MS + 100; ms += 100) {
    zoom.seen(0.2 + ms / 1e6 + 1e-7, true);
    vi.advanceTimersByTime(100);
  }
  expect(log.slice(3, 5)).toEqual(['free', 'hold']);
});

it('never leaves a page held: not when the gesture ends mid redraw, nor when the page takes the wheel', () => {
  const { zoom, log } = watched();
  zoom.seen(0.49, true);
  zoom.seen(0.2, true);
  zoom.stop();
  vi.advanceTimersByTime(1000);
  expect(log).toEqual(['hold', 'free']);

  zoom.seen(0.21, true);
  zoom.seen(0.22, false);
  expect(log).toEqual(['hold', 'free', 'hold', 'free']);
});
