import { describe, expect, it } from 'vitest';
import { Goes, ringsOf, type Aim, type Way } from './rings';

const SCALE = 425 / 1440;
const ORIGIN = { x: 100, y: 200 };
const STAYS: Aim = { goes: Goes.Stays, edge: null, to: null };
const way = (y: number, extra: Partial<Way> = {}): Way => ({ x: 120, y, w: 160, h: 40, tag: 'a', href: '/x', src: '', ...extra });

describe('rings on a whole page', () => {
  const ways = [way(20, { fixed: true }), way(400), way(4100, { w: 300, h: 60 })];
  const rings = ringsOf(ORIGIN, ways, SCALE, () => STAYS);

  it('rings every way out', () => {
    expect(rings).toHaveLength(ways.length);
  });

  it('puts each ring over its element within 2 px', () => {
    rings.forEach((ring) => {
      expect(Math.abs(ring.x - (ORIGIN.x + ring.way.x * SCALE))).toBeLessThan(2);
      expect(Math.abs(ring.y - (ORIGIN.y + ring.way.y * SCALE))).toBeLessThan(2);
      expect(Math.abs(ring.h - ring.way.h * SCALE)).toBeLessThan(2);
    });
  });

  it('keeps a tiny element visible', () => {
    expect(ringsOf(ORIGIN, [way(10, { w: 2, h: 2 })], SCALE, () => STAYS)[0].w).toBeGreaterThanOrEqual(6);
  });
});
