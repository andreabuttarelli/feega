import { describe, expect, it } from 'vitest';
import { INK_DARK, INK_LIGHT, cssOf, inkOn } from './phone-tone';

describe('inkOn', () => {
  it('writes dark type on a light page and light type on a dark one', () => {
    expect(inkOn([250, 247, 240])).toBe(INK_DARK);
    expect(inkOn([14, 14, 14])).toBe(INK_LIGHT);
  });

  it('keeps light type on a saturated blue', () => {
    expect(inkOn([42, 92, 255])).toBe(INK_LIGHT);
  });
});

describe('cssOf', () => {
  it('writes the colour for a style attribute', () => {
    expect(cssOf([1, 2, 3])).toBe('rgb(1 2 3)');
  });
});
