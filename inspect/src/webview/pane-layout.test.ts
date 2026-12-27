import { describe, expect, it } from 'vitest';
import { ChatSide, Drop, barOf, closedTab, evened, fits, freshLayout, fromSplit, groupOf, hasRoom, joined, layoutOf, leadOf, openViews, pulled, rectsOf, scattered, separated, settled, shownTab, tabsOf, withChat, type Layout } from './pane-layout';

const TABS = ['page', 'map', 'data', 'doc'];
const start = () => freshLayout('page');
const beside = () => joined(start(), 'map', 'page', Drop.Right);
const stacked = () => joined(beside(), 'data', 'map', Drop.Below);
const shape = (layout: Layout) => openViews(layout).columns.map((column) => column.panes.map((pane) => pane.tab));
const bar = (layout: Layout) => barOf(TABS, layout).map((one) => one.tabs.join('+'));

describe('one tab bar', () => {
  it('counts views shown together as one tab, where the first of them stood', () => {
    expect(bar(start())).toEqual(['page', 'map', 'data', 'doc']);
    expect(bar(stacked())).toEqual(['page+map+data', 'doc']);
  });

  it('shows a normal tab alone, and the whole group again when one of its views is asked for', () => {
    const alone = shownTab(stacked(), 'doc');

    expect(shape(alone)).toEqual([['doc']]);
    expect(shape(shownTab(alone, 'data'))).toEqual([['page'], ['map', 'data']]);
    expect(openViews(shownTab(alone, 'data')).focus).toBe('data');
  });

  it('keeps several groups', () => {
    const two = joined(shownTab(beside(), 'data'), 'doc', 'data', Drop.Left);

    expect(bar(two)).toEqual(['page+map', 'doc+data']);
    expect(shape(two)).toEqual([['doc'], ['data']]);
  });
});

describe('joining', () => {
  it('makes a group from two tabs, and adds a third to it', () => {
    expect(shape(beside())).toEqual([['page'], ['map']]);
    expect(shape(stacked())).toEqual([['page'], ['map', 'data']]);
  });

  it('moves a view inside its group', () => {
    expect(shape(joined(stacked(), 'data', 'page', Drop.Above))).toEqual([['data', 'page'], ['map']]);
  });

  it('takes a view out of the group it was in', () => {
    const next = joined(shownTab(stacked(), 'doc'), 'data', 'doc', Drop.Right);

    expect(bar(next)).toEqual(['page+map', 'doc+data']);
  });

  it('leaves everything alone when a tab is dropped on itself', () => {
    const lone = start();

    expect(joined(lone, 'page', 'page', Drop.Below)).toBe(lone);
  });
});

describe('separating', () => {
  it('gives a view its own tab, and turns a group of one back into a tab', () => {
    const next = separated(beside(), 'map');

    expect(next.groups).toEqual([]);
    expect(shape(next)).toEqual([['map']]);
    expect(bar(separated(stacked(), 'data'))).toEqual(['page+map', 'data', 'doc']);
  });

  it('separates all, and stays on the view in use', () => {
    const next = scattered(stacked(), groupOf(stacked(), 'map')!.id);

    expect(bar(next)).toEqual(TABS);
    expect(shape(next)).toEqual([['data']]);
  });

  it('closes one view and keeps the others', () => {
    expect(shape(closedTab(stacked(), 'data', 'doc'))).toEqual([['page'], ['map']]);
    expect(shape(closedTab(beside(), 'map', 'doc'))).toEqual([['page']]);
    expect(shape(closedTab(start(), 'page', 'doc'))).toEqual([['doc']]);
  });
});

describe('sizes', () => {
  it('moves the edge between two views only, and evens them out', () => {
    const wide = pulled(stacked(), 'page', false, 0.7);

    expect(openViews(wide).columns.map((column) => column.size)).toEqual([0.7, expect.closeTo(0.3)]);
    expect(openViews(evened(wide, 'page', false)).columns.map((column) => column.size)).toEqual([0.5, 0.5]);
    expect(openViews(pulled(wide, 'map', true, 0.2)).columns[1].panes.map((pane) => pane.size)).toEqual([0.2, 0.8]);
    expect(openViews(pulled(wide, 'page', false, 5)).columns[1].size).toBeGreaterThan(0.1);
  });

  it('gives each view its place in the area', () => {
    expect(rectsOf(openViews(stacked())).map(({ x, y, w, h }) => [x, y, w, h])).toEqual([[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]]);
  });

  it('counts the views there would be, without the one that moves away', () => {
    const room = { w: 500, h: 400 };

    expect(hasRoom(start(), { beside: 'page', drop: Drop.Right }, room)).toBe(true);
    expect(hasRoom(beside(), { beside: 'page', drop: Drop.Right }, room, 'doc')).toBe(false);
    expect(hasRoom(beside(), { beside: 'page', drop: Drop.Left }, room, 'map')).toBe(true);
    expect(hasRoom(stacked(), { beside: 'map', drop: Drop.Below }, room, 'doc')).toBe(false);
    expect(fits(openViews(stacked()), { w: 400, h: 800 })).toBe(false);
    expect(fits(openViews(stacked()), { w: 900, h: 800 })).toBe(true);
  });
});

describe('which tab holds the canvas', () => {
  const canvas = (id: string) => id === 'page' || id === 'board';

  it('stays on the page while another view is used, and moves only for another canvas', () => {
    const two = joined(start(), 'board', 'page', Drop.Right);

    expect(leadOf(openViews(beside()), canvas, 'page', 'map')).toBe('page');
    expect(leadOf(openViews(two), canvas, 'page', 'board')).toBe('board');
    expect(leadOf(openViews(freshLayout('doc')), canvas, 'page', 'doc')).toBe('doc');
  });
});

describe('what was stored', () => {
  it('drops tabs that no longer exist', () => {
    const next = settled(stacked(), ['page', 'data', 'fresh'], 'page');

    expect(shape(next)).toEqual([['page'], ['data']]);
    expect(settled(next, ['page', 'data', 'fresh'], 'page')).toBe(next);
    expect(shape(settled(next, ['fresh'], 'gone'))).toEqual([['fresh']]);
  });

  it('comes back as it was saved', () => {
    const saved = withChat(stacked(), ChatSide.Right);

    expect(layoutOf(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it('opens the panes of the older version as one group, and ignores what it cannot read', () => {
    const old = { v: 1, chat: 'right', focus: 'v2', columns: [{ id: 'c1', size: 0.6, panes: [{ id: 'v1', size: 1, tabs: ['page', 'doc'], shown: 'page' }] }, { id: 'c2', size: 0.4, panes: [{ id: 'v2', size: 1, tabs: ['map'], shown: 'map' }] }] };
    const next = layoutOf(old)!;

    expect(shape(next)).toEqual([['page'], ['map']]);
    expect([next.chat, next.shown]).toEqual([ChatSide.Right, 'map']);
    expect(shape(fromSplit(TABS, 'page', 'map')!)).toEqual([['page'], ['map']]);
    expect(fromSplit(TABS, 'page', 'gone')).toBeNull();
    for (const broken of [null, 7, {}, { v: 1, columns: 'x' }, { v: 1, columns: [{ panes: [null] }] }, { v: 2 }, { v: 2, shown: 'a', groups: 'x' }, { v: 99, columns: [] }]) {
      const read = layoutOf(broken);
      expect(read === null || read.groups.length === 0).toBe(true);
    }
  });

  it('never puts one tab in two places', () => {
    const twice = { v: 2, chat: 'left', shown: 'a', groups: [{ id: 'g1', focus: 'a', columns: [{ size: 1, panes: [{ tab: 'a', size: 1 }] }, { size: 1, panes: [{ tab: 'b', size: 1 }] }] }, { id: 'g2', focus: 'a', columns: [{ size: 1, panes: [{ tab: 'a', size: 1 }] }, { size: 1, panes: [{ tab: 'c', size: 1 }] }] }] };

    expect(layoutOf(twice)!.groups.map(tabsOf)).toEqual([['a', 'b']]);
  });
});
