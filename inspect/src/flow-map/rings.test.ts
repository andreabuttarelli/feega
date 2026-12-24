import { describe, expect, it } from 'vitest';
import { Goes, cropHeight, cropsOf, ringsOf, type Aim, type Way } from './rings';

const SCALE = 425 / 1440;
const VIEW = 900;
const GAP = 10;
const ORIGIN = { x: 100, y: 200 };
const STAYS: Aim = { goes: Goes.Stays, edge: null, to: null };
const way = (y: number, extra: Partial<Way> = {}): Way => ({ x: 120, y, w: 160, h: 40, tag: 'a', href: '/x', ...extra });

const longPage = [way(20, { fixed: true, text: 'menu' }), way(400), way(1500), way(1560), way(2800), way(4100, { w: 300, h: 60 })];

describe('rings on a long page', () => {
  const crops = cropsOf(longPage, VIEW, 4300, SCALE, GAP);
  const rings = ringsOf(ORIGIN, longPage, crops, () => STAYS);

  it('rings every way out, none hidden', () => {
    expect(rings).toHaveLength(longPage.length);
  });

  it('keeps each ring whole inside the picture it is drawn in', () => {
    for (const ring of rings) {
      const top = ORIGIN.y + ring.crop * (cropHeight(crops) + GAP);

      expect(ring.y).toBeGreaterThanOrEqual(top);
      expect(ring.y + ring.h).toBeLessThanOrEqual(top + cropHeight(crops));
    }
  });

  it('puts each ring over its element within 2 px', () => {
    for (const ring of rings) {
      const top = ORIGIN.y + ring.crop * (cropHeight(crops) + GAP);
      const expected = top + (ring.way.y - crops.tops[ring.crop]) * SCALE;

      expect(Math.abs(ring.y - expected)).toBeLessThan(2);
      expect(Math.abs(ring.x - (ORIGIN.x + ring.way.x * SCALE))).toBeLessThan(2);
    }
  });

  it('rings the sticky header only in the first picture', () => {
    expect(rings.filter((ring) => ring.way.fixed).map((ring) => ring.crop)).toEqual([0]);
  });

  it('uses fewer pictures than ways out when ways are close', () => {
    expect(crops.tops.length).toBeLessThan(longPage.length);
  });
});

describe('rings on a short page', () => {
  it('has one picture for a page with no way out', () => {
    expect(cropsOf([], VIEW, 600, SCALE, GAP).tops).toEqual([0]);
  });
});
