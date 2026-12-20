import { describe, expect, it } from 'vitest';
import { DataKind, EMPTY_HINT, isEmpty, keptSelection, matching, movedBefore, type DataLists } from './data-mode';

const lists = (over: Partial<DataLists> = {}): DataLists => ({
  tables: [{ id: 'posts', title: 'Posts' }],
  views: [{ kind: DataKind.Dashboard, id: 'launch', title: 'Launch' }],
  ...over
});

describe('data mode lists', () => {
  it('opens the first view when nothing is open, since an agent made it to be seen', () => {
    expect(keptSelection(null, lists())).toEqual({ kind: DataKind.Dashboard, id: 'launch' });
  });

  it('opens the first table when there are no views', () => {
    expect(keptSelection(null, lists({ views: [] }))).toEqual({ kind: DataKind.Table, id: 'posts' });
  });

  it('keeps what is open while it still exists', () => {
    expect(keptSelection({ kind: DataKind.Table, id: 'posts' }, lists())).toEqual({ kind: DataKind.Table, id: 'posts' });
  });

  it('moves to the first thing when what was open is gone', () => {
    expect(keptSelection({ kind: DataKind.Dashboard, id: 'old' }, lists())).toEqual({ kind: DataKind.Dashboard, id: 'launch' });
  });

  it('opens nothing in a project with no tables and no views', () => {
    expect(keptSelection(null, lists({ tables: [], views: [] }))).toBeNull();
  });

  it('is empty only when there is neither a table nor a view', () => {
    expect(isEmpty(lists())).toBe(false);
    expect(isEmpty(lists({ views: [] }))).toBe(false);
    expect(isEmpty(lists({ tables: [], views: [] }))).toBe(true);
  });

  it('filters both lists by a search, ignoring case', () => {
    const found = matching(lists({ views: [{ kind: DataKind.Dashboard, id: 'launch', title: 'Launch' }, { kind: DataKind.View, id: 'signups', title: 'Waitlist signups' }] }), 'LAUN');

    expect(found.tables).toEqual([]);
    expect(found.views.map((v) => v.id)).toEqual(['launch']);
  });

  it('tells the user an agent can make a view', () => {
    expect(EMPTY_HINT).toMatch(/ask your agent for a dashboard of/i);
  });
});

describe('moving a view in the list', () => {
  const ids = ['a', 'b', 'c'];

  it('takes the place of the view it is dropped on', () => {
    expect(movedBefore(ids, 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(movedBefore(ids, 'a', 'c')).toEqual(['b', 'c', 'a']);
  });

  it('changes nothing when dropped on itself or on something unknown', () => {
    expect(movedBefore(ids, 'a', 'a')).toEqual(ids);
    expect(movedBefore(ids, 'a', 'x')).toEqual(ids);
  });
});
