import { describe, expect, it } from 'vitest';
import { SortDir, nextSorting, sortedRows } from './sorted-rows';

const rows = [{ n: 'b', v: 2 }, { n: 'a', v: 10 }, { n: 'c', v: null }];

describe('sorting a table by hand', () => {
  it('goes biggest first, then smallest first, then back to the order given', () => {
    const first = nextSorting(null, 'v');
    const second = nextSorting(first, 'v');

    expect(first).toEqual({ column: 'v', dir: SortDir.Desc });
    expect(second).toEqual({ column: 'v', dir: SortDir.Asc });
    expect(nextSorting(second, 'v')).toBeNull();
    expect(nextSorting(second, 'n')).toEqual({ column: 'n', dir: SortDir.Desc });
  });

  it('sorts numbers as numbers and puts empty cells last', () => {
    expect(sortedRows(rows, { column: 'v', dir: SortDir.Desc }).map((r) => r.n)).toEqual(['a', 'b', 'c']);
    expect(sortedRows(rows, { column: 'v', dir: SortDir.Asc }).map((r) => r.n)).toEqual(['b', 'a', 'c']);
  });

  it('sorts text and leaves the rows alone with no sorting', () => {
    expect(sortedRows(rows, { column: 'n', dir: SortDir.Asc }).map((r) => r.n)).toEqual(['a', 'b', 'c']);
    expect(sortedRows(rows, null)).toBe(rows);
  });
});
