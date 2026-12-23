import { describe, expect, it } from 'vitest';
import { STOP_BELOW, flickStep, velocityOf } from './canvas-flick';

describe('velocityOf', () => {
  it('reads the speed of the last moves, in pixels per millisecond', () => {
    const samples = [
      { t: 0, x: 0, y: 0 },
      { t: 50, x: 50, y: 0 },
      { t: 100, x: 150, y: 50 }
    ];

    expect(velocityOf(samples)).toEqual({ x: 1.5, y: 0.5 });
  });

  it('ignores moves older than a moment before the release', () => {
    const samples = [
      { t: 0, x: 0, y: 0 },
      { t: 1000, x: 100, y: 0 },
      { t: 1050, x: 100, y: 0 }
    ];

    expect(velocityOf(samples)).toEqual({ x: 0, y: 0 });
  });

  it('gives no speed for one sample', () => {
    expect(velocityOf([{ t: 0, x: 1, y: 1 }])).toEqual({ x: 0, y: 0 });
  });
});

describe('flickStep', () => {
  it('moves by the speed over the time and slows down', () => {
    const next = flickStep({ x: 1, y: -1 }, 16);

    expect(next.dx).toBe(16);
    expect(next.dy).toBe(-16);
    expect(Math.abs(next.v.x)).toBeLessThan(1);
  });

  it('stops when slow', () => {
    expect(flickStep({ x: STOP_BELOW / 2, y: 0 }, 16).v).toEqual({ x: 0, y: 0 });
  });
});
