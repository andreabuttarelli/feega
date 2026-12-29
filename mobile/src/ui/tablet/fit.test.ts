import { describe, expect, it } from 'vitest';
import { Column } from '../../layout';
import { swipesWidth, wholeRows } from './fit';

describe('swipesWidth', () => {
  it('narrows a landscape column so the page picture keeps its headline', () => {
    expect(swipesWidth({ width: 1194, height: 834 }, Column.Form)).toBe(442);
  });

  it('leaves portrait as asked', () => {
    expect(swipesWidth({ width: 834, height: 1194 }, Column.Form)).toBe(Column.Form);
  });
});

describe('wholeRows', () => {
  it('drops the row that would be cut', () => {
    expect(wholeRows(400, 68)).toBe(340);
  });

  it('keeps one row in a tiny room', () => {
    expect(wholeRows(40, 68)).toBe(68);
  });
});
