import { describe, expect, it } from 'vitest';
import { FLIGHT_MAX_MS, FLIGHT_MIN_MS, bridgeBetween, crumbsOf, flightMs, pointAlong } from './swarm-travel';

const A = { x: 0, y: 0, width: 400, height: 800 };
const B = { x: 1000, y: 100, width: 400, height: 800 };

describe('flightMs', () => {
  it('stays between 0.8 and 1.2 seconds however far the cards are', () => {
    expect(flightMs(10)).toBe(FLIGHT_MIN_MS);
    expect(flightMs(1e6)).toBe(FLIGHT_MAX_MS);
    expect(flightMs(1500)).toBeGreaterThanOrEqual(FLIGHT_MIN_MS);
    expect(flightMs(1500)).toBeLessThanOrEqual(FLIGHT_MAX_MS);
  });
});

describe('pointAlong', () => {
  const path = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];

  it('starts and ends on the path and walks it by length', () => {
    expect(pointAlong(path, 0)).toEqual({ x: 0, y: 0 });
    expect(pointAlong(path, 1)).toEqual({ x: 100, y: 100 });
    expect(pointAlong(path, 0.5)).toEqual({ x: 100, y: 0 });
    expect(pointAlong(path, 0.75)).toEqual({ x: 100, y: 50 });
  });
});

describe('bridgeBetween', () => {
  it('leaves the side of the source card that faces the destination and lands on the other', () => {
    const path = bridgeBetween(A, B);

    expect(path[0].x).toBe(A.x + A.width);
    expect(path.at(-1)!.x).toBe(B.x);
    expect(path.length).toBeGreaterThan(3);
  });

  it('works right to left', () => {
    const path = bridgeBetween(B, A);

    expect(path[0].x).toBe(B.x);
    expect(path.at(-1)!.x).toBe(A.x + A.width);
  });
});

describe('crumbsOf', () => {
  it('lists the routes visited, once in a row', () => {
    expect(crumbsOf(['/', '/', '/pricing', '/pricing', '/docs', '/pricing'])).toEqual(['/', '/pricing', '/docs', '/pricing']);
  });
});
