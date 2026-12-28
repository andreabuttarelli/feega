import { describe, expect, it } from 'vitest';
import { contrastOf, over } from './contrast';

describe('contrastOf', () => {
  it('is 21 for white on black', () => {
    expect(contrastOf('#ffffff', '#000000')).toBeCloseTo(21, 1);
  });

  it('is 1 for the same colour', () => {
    expect(contrastOf('#ff5100', '#ff5100')).toBeCloseTo(1, 5);
  });
});

describe('over', () => {
  it('mixes a translucent colour onto a ground', () => {
    expect(over({ hex: '#000000', alpha: 0.5 }, '#ffffff')).toBe('#808080');
  });
});
