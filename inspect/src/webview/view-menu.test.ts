import { describe, expect, it } from 'vitest';
import { RowKind, type MenuRow } from './menu-rows';
import { viewMenuGroups, versionLabel } from './view-menu';

const none = () => undefined;
const actions = (versions: Parameters<typeof viewMenuGroups>[0]['versions']) => ({ icon: 'chart', versions, onrename: none, onicon: none, onadd: none, onrevert: none, onremove: none });
const pageOf = (rows: MenuRow[], id: string) => rows.find((row) => row.id === id) as Extract<MenuRow, { kind: RowKind.Page }>;

describe('the menu of a view tab', () => {
  it('asks before it deletes a view', () => {
    const delete_ = pageOf(viewMenuGroups(actions([])).flat(), 'view-delete');

    expect(delete_.groups.flat().map((row) => row.kind)).toEqual([RowKind.Note, RowKind.Action]);
  });

  it('lists the earlier versions, newest first as given', () => {
    const page = pageOf(viewMenuGroups(actions([{ version: 2, title: 'T', cards: 3, at: 2000 }, { version: 1, title: 'T', cards: 1, at: 1000 }])).flat(), 'view-versions');

    expect(page.groups.flat().map((row) => row.id)).toEqual(['version-2', 'version-1']);
  });

  it('says there is nothing yet, and says it is loading before they arrive', () => {
    expect(pageOf(viewMenuGroups(actions([])).flat(), 'view-versions').groups.flat()[0]).toMatchObject({ label: 'No earlier versions yet' });
    expect(pageOf(viewMenuGroups(actions(null)).flat(), 'view-versions').groups.flat()[0]).toMatchObject({ label: 'Loading' });
  });

  it('counts the cards in a label', () => {
    expect(versionLabel({ version: 1, title: 'T', cards: 1, at: 0 })).toMatch(/1 card$/);
    expect(versionLabel({ version: 1, title: 'T', cards: 4, at: 0 })).toMatch(/4 cards$/);
  });
});
