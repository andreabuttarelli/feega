import { describe, expect, it } from 'vitest';
import { lengthOf } from './token-math';

describe('lengthOf', () => {
  for (const [text, css] of [
    ['16', '16px'],
    ['1.5rem', '1.5rem'],
    ['4px * 2', '8px'],
    ['(4 + 4) * 1.5', '12px'],
    ['16px / 2 - 2', '6px'],
    ['-4px', '-4px'],
    ['8 -2', '6px'],
    ['0', '0px'],
    ['10 / 3', '3.3333px']
  ]) {
    it(`reads ${text} as ${css}`, () => {
      expect(lengthOf(text)).toBe(css);
    });
  }

  for (const text of ['', 'auto', '4px 8px', '1rem + 4px', '4px * 2px', '8 / 0', '(4', 'roundTo(4, 2)', '4px; color: red']) {
    it(`refuses ${text || 'nothing'}`, () => {
      expect(lengthOf(text)).toBeNull();
    });
  }
});
