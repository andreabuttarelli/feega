import { describe, expect, it } from 'vitest';
import { areaPath, linePath, niceMax, shortDay, splitPartial } from './area-layout';

describe('niceMax', () => {
  it('rounds up to 1, 2, 5 or 10 times a power of ten', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(11)).toBe(20);
    expect(niceMax(34)).toBe(50);
    expect(niceMax(51)).toBe(100);
    expect(niceMax(1200)).toBe(2000);
  });

  it('keeps an exact step', () => {
    expect(niceMax(50)).toBe(50);
  });
});

describe('shortDay', () => {
  it('writes month and day', () => {
    expect(shortDay('2026-12-04')).toBe('Dec 4');
    expect(shortDay('2026-01-31')).toBe('Jan 31');
  });
});

describe('paths', () => {
  const coords = [{ x: 0, y: 10 }, { x: 5, y: 4 }, { x: 10, y: 8 }];

  it('draws a line through the points', () => {
    expect(linePath(coords)).toBe('M0,10 L5,4 L10,8');
  });

  it('draws nothing for no points', () => {
    expect(linePath([])).toBe('');
    expect(areaPath([], 20)).toBe('');
  });

  it('closes the area down to the baseline', () => {
    expect(areaPath(coords, 20)).toBe('M0,10 L5,4 L10,8 L10,20 L0,20 Z');
  });
});

describe('splitPartial', () => {
  const points = [{ partial: false }, { partial: false }, { partial: true }];

  it('draws full days solid and links the partial day to the last full one as dashed', () => {
    expect(splitPartial(points)).toEqual({ solid: [0, 1], dashed: [1, 2] });
  });

  it('has no dashed part when every day is full', () => {
    expect(splitPartial([{ partial: false }, { partial: false }])).toEqual({ solid: [0, 1], dashed: [] });
  });

  it('has nothing solid when only the partial day exists', () => {
    expect(splitPartial([{ partial: true }])).toEqual({ solid: [], dashed: [0] });
  });
});
