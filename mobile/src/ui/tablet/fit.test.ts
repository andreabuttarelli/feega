import { describe, expect, it } from 'vitest';
import { wholeRows } from './fit';

describe('wholeRows', () => {
  it('drops the row that would be cut', () => {
    expect(wholeRows(400, 68)).toBe(340);
  });

  it('keeps one row in a tiny room', () => {
    expect(wholeRows(40, 68)).toBe(68);
  });
});
