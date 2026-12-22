import { describe, expect, it } from 'vitest';
import { prose } from './theme';

describe('prose', () => {
  it('body text breathes: line height is 1.4 times the size', () => {
    expect(prose(14)).toEqual({ fontSize: 14, lineHeight: 20 });
    expect(prose(12)).toEqual({ fontSize: 12, lineHeight: 17 });
  });
});
