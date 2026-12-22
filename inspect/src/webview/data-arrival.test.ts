import { describe, expect, it } from 'vitest';
import { DataKind, isListed, type DataLists } from './data-mode';
import { sameRow } from './data-view';

const lists: DataLists = { tables: [{ id: 'posts', title: 'Posts' }], views: [{ kind: DataKind.View, id: 'people', title: 'People' }] };

describe('an arrival in Data', () => {
  it('knows a listed view and an unlisted one', () => {
    expect(isListed({ kind: DataKind.View, id: 'people' }, lists)).toBe(true);
    expect(isListed({ kind: DataKind.View, id: 'gone' }, lists)).toBe(false);
    expect(isListed({ kind: DataKind.Table, id: 'posts' }, lists)).toBe(true);
  });

  it('finds the open row again when the rows were read anew', () => {
    const open = { id: 1, name: 'Ada' };

    expect(sameRow(open, [{ id: 0, name: 'Bo' }, { id: 1, name: 'Ada' }], null)).toEqual({ id: 1, name: 'Ada' });
  });

  it('finds the open row by its key when the row was edited', () => {
    expect(sameRow({ id: 1, name: 'Ada' }, [{ id: 1, name: 'Ada L.' }], 'id')).toEqual({ id: 1, name: 'Ada L.' });
  });

  it('lets go of a row that is gone', () => {
    expect(sameRow({ id: 1, name: 'Ada' }, [{ id: 2, name: 'Bo' }], null)).toBeNull();
  });
});
