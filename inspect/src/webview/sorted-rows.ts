import type { Cell, Row } from '../host/data/data-model';

export enum SortDir {
  Asc = 'asc',
  Desc = 'desc'
}

export type Sorting = { column: string; dir: SortDir } | null;

const shown = (cell: Cell | undefined) => (cell === null || cell === undefined ? '' : String(cell));

export function nextSorting(current: Sorting, column: string): Sorting {
  if (current?.column !== column) {
    return { column, dir: SortDir.Desc };
  }

  return current.dir === SortDir.Desc ? { column, dir: SortDir.Asc } : null;
}

export function sortedRows(rows: Row[], sorting: Sorting): Row[] {
  if (!sorting) {
    return rows;
  }
  const sign = sorting.dir === SortDir.Asc ? 1 : -1;

  return [...rows].sort((a, b) => {
    const [x, y] = [a[sorting.column], b[sorting.column]];
    if (x === null || x === undefined) {
      return 1;
    }
    if (y === null || y === undefined) {
      return -1;
    }

    return (typeof x === 'number' && typeof y === 'number' ? x - y : shown(x).localeCompare(shown(y))) * sign;
  });
}
