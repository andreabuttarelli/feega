import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAUSE_MAX_MS, keepAlive, nextBeat } from './alive';

const steady = (value: number) => () => value;

describe('a living face', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('blinks, glances and changes expression, never to the face it rests on', () => {
    expect(nextBeat('wide', steady(0)).face).toBeNull();
    expect(nextBeat('wide', steady(0)).eyes.squash).toBeLessThan(1);
    expect(nextBeat('wide', steady(0.5)).eyes.x + nextBeat('wide', steady(0.5)).eyes.y).not.toBe(0);
    expect(nextBeat('wide', steady(0.99)).face).not.toBeNull();
    expect(nextBeat('wide', steady(0.99)).face).not.toBe('wide');
  });

  it('comes back to rest after each beat and starts at its own moment', () => {
    const early: (string | null)[] = [];
    const late: (string | null)[] = [];
    const stops = [keepAlive(null, () => 'wide', (_, face) => early.push(face), steady(0.01)), keepAlive(null, () => 'wide', (_, face) => late.push(face), steady(0.99))];

    vi.advanceTimersByTime(2000);
    expect(early.length).toBeGreaterThan(0);
    expect(late).toHaveLength(0);
    vi.advanceTimersByTime(PAUSE_MAX_MS * 2);
    expect(late.length).toBeGreaterThan(1);
    expect(late[1]).toBeNull();
    stops.forEach((stop) => stop());
  });

  it('stays still for who asked for less motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const seen: unknown[] = [];
    keepAlive(null, () => 'wide', (eyes) => seen.push(eyes), steady(0.5));

    vi.advanceTimersByTime(PAUSE_MAX_MS * 3);
    expect(seen).toEqual([]);
  });
});
