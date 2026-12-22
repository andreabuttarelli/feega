import { describe, expect, it } from 'vitest';
import { ROW_PX, WINDOW_FROM_ROWS, rowRange, scrolledTo } from './tree-window';

const TOTAL = 5000;

describe('tree window', () => {
  it('draws only the rows in view plus a margin', () => {
    const { first, last } = rowRange({ top: 100 * ROW_PX, height: 20 * ROW_PX }, TOTAL);

    expect(first).toBeLessThan(100);
    expect(first).toBeGreaterThan(80);
    expect(last).toBeGreaterThan(120);
    expect(last - first).toBeLessThan(60);
  });

  it('starts at the first row at the top', () => {
    expect(rowRange({ top: 0, height: 20 * ROW_PX }, TOTAL).first).toBe(0);
  });

  it('stops at the last row at the bottom', () => {
    expect(rowRange({ top: TOTAL * ROW_PX, height: 20 * ROW_PX }, TOTAL).last).toBe(TOTAL);
  });

  it('draws nothing past the end of a short tree', () => {
    expect(rowRange({ top: 0, height: 20 * ROW_PX }, 3)).toEqual({ first: 0, last: 3 });
  });

  it('only windows a tree large enough to need it', () => {
    expect(WINDOW_FROM_ROWS).toBeGreaterThan(100);
  });

  it('puts a row in the middle of the view', () => {
    expect(scrolledTo(1000, 40, 400)).toBe(40 + 1000 * ROW_PX - 200);
  });

  it('never scrolls above the top', () => {
    expect(scrolledTo(0, 0, 400)).toBe(0);
  });
});
