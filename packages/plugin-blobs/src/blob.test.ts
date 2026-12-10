import { describe, expect, it } from 'vitest';
import { Animation, DEFAULT_BLOB, GradientKind, dataOf, parseBlob, pathOf, shuffled, type Blob } from './blob';

const attributesOf = (data: Record<string, string>) => Object.entries(data).map(([name, value]) => ({ name, value }));
const numbersOf = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const anchorsOf = (d: string) => [...d.matchAll(/(?:^M |[\d.] )(-?[\d.]+) (-?[\d.]+)(?= C| Z)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe('the blob path', () => {
  it('is one closed smooth path', () => {
    const d = pathOf(DEFAULT_BLOB);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d.match(/M/g)).toHaveLength(1);
    expect(d.match(/C/g)).toHaveLength(DEFAULT_BLOB.points);
  });

  it('is the same for the same seed and different for another', () => {
    expect(pathOf(DEFAULT_BLOB)).toBe(pathOf({ ...DEFAULT_BLOB }));
    expect(pathOf({ ...DEFAULT_BLOB, seed: DEFAULT_BLOB.seed + 1 })).not.toBe(pathOf(DEFAULT_BLOB));
  });

  it('has one curve per point', () => {
    expect(pathOf({ ...DEFAULT_BLOB, points: 9 }).match(/C/g)).toHaveLength(9);
  });

  it('stays inside the 200 by 200 box at full irregularity', () => {
    for (const value of numbersOf(pathOf({ ...DEFAULT_BLOB, irregularity: 100, points: 12 }))) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(200);
    }
  });

  it('is a regular ring when irregularity is zero', () => {
    const radii = anchorsOf(pathOf({ ...DEFAULT_BLOB, irregularity: 0 })).map(([x, y]) => Math.hypot(x - 100, y - 100));
    expect(radii).toHaveLength(DEFAULT_BLOB.points + 1);
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(0.2);
  });

  it('morph shapes have the same point count and differ from each other', () => {
    const first = pathOf(DEFAULT_BLOB, 0);
    const second = pathOf(DEFAULT_BLOB, 1);
    expect(second).not.toBe(first);
    expect(second.match(/C/g)).toHaveLength(first.match(/C/g)!.length);
  });
});

describe('the blob parameters in data attributes', () => {
  const blob: Blob = { seed: 4242, points: 7, irregularity: 55, gradient: GradientKind.Radial, colors: ['#111111', '#222222', '#333333'], angle: 200, animation: Animation.Morph, speed: 8, blur: 12 };

  it('read back what was written', () => {
    expect(parseBlob(attributesOf(dataOf(blob)))).toEqual(blob);
  });

  it('are plain strings on the svg', () => {
    expect(dataOf(blob)).toMatchObject({ 'data-blob': '1', 'data-seed': '4242', 'data-points': '7', 'data-gradient': 'radial', 'data-colors': '#111111,#222222,#333333', 'data-animation': 'morph', 'data-blur': '12' });
  });

  it('are not a blob without the marker', () => {
    expect(parseBlob([{ name: 'class', value: 'x' }])).toBeNull();
  });

  it('fall back to the defaults for a missing or damaged value', () => {
    const parsed = parseBlob([{ name: 'data-blob', value: '1' }, { name: 'data-points', value: 'many' }, { name: 'data-colors', value: 'red' }]);
    expect(parsed).toEqual(DEFAULT_BLOB);
  });

  it('keep numbers inside their range', () => {
    const parsed = parseBlob(attributesOf({ ...dataOf(blob), 'data-points': '99', 'data-blur': '-4', 'data-speed': '0' }));
    expect(parsed).toMatchObject({ points: 12, blur: 0, speed: 1 });
  });
});

describe('shuffle', () => {
  it('gives a new seed and keeps everything else', () => {
    const next = shuffled(DEFAULT_BLOB, () => 0.5);
    expect(next.seed).not.toBe(DEFAULT_BLOB.seed);
    expect({ ...next, seed: 0 }).toEqual({ ...DEFAULT_BLOB, seed: 0 });
  });
});
