import { describe, expect, it } from 'vitest';
import { SHAPES, outlineOf } from './face-shapes';

const pointsOf = (d: string): [number, number][] => [...d.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

const areaOf = (d: string): number => {
  const p = pointsOf(d);

  return Math.abs(p.reduce((sum, [x, y], i) => sum + (x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y), 0) / 2);
};

describe('face shapes', () => {
  it('has fourteen shapes with distinct ids', () => {
    expect(new Set(SHAPES.map((row) => row.id)).size).toBe(14);
  });

  it('draws every shape with the same area', () => {
    const areas = SHAPES.map((row) => areaOf(outlineOf(row)));

    areas.forEach((area) => expect(area / areas[0]).toBeCloseTo(1, 1));
  });

  it('keeps every shape inside the padded 52 unit view', () => {
    SHAPES.forEach((row) => pointsOf(outlineOf(row)).forEach(([x, y]) => expect(x > -6 && y > -6 && x < 46 && y < 46).toBe(true)));
  });
});
