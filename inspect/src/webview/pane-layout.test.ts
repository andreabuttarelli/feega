import { describe, expect, it } from 'vitest';
import { ChatSide, Drop, closedTab, evened, folded, fits, fromSplit, hasRoom, layoutOf, leadOf, narrowed, oneView, paneOf, placed, pulled, rectsOf, settled, shownTab, withChat, type Layout } from './pane-layout';

const TABS = ['page', 'map', 'data', 'doc'];
const shape = (layout: Layout) => layout.columns.map((column) => column.panes.map((pane) => pane.tabs.join('+')));
const start = () => oneView(ChatSide.Left, TABS, 'page');
const beside = () => placed(start(), 'map', paneOf(start(), 'page')!.id, Drop.Right);
const stacked = () => placed(beside(), 'data', paneOf(beside(), 'map')!.id, Drop.Below);

describe('splitting', () => {
  it('puts a tab in a column beside, and another one under it', () => {
    expect(shape(beside())).toEqual([['page+data+doc'], ['map']]);
    expect(shape(stacked())).toEqual([['page+doc'], ['map', 'data']]);
    expect(stacked().columns.map((column) => column.size)).toEqual([0.5, 0.5]);
  });

  it('moves a tab into the middle of a view and closes the view it leaves empty', () => {
    const next = placed(beside(), 'map', paneOf(beside(), 'page')!.id, Drop.Middle);

    expect(shape(next)).toEqual([['page+data+doc+map']]);
    expect(next.columns[0].size).toBe(1);
    expect(paneOf(next, 'map')!.shown).toBe('map');
  });

  it('leaves everything alone when a lone tab is split from itself', () => {
    const lone = beside();

    expect(placed(lone, 'map', paneOf(lone, 'map')!.id, Drop.Below)).toBe(lone);
  });

  it('moves a lone tab from under to beside without losing its view', () => {
    const next = placed(stacked(), 'data', paneOf(stacked(), 'map')!.id, Drop.Left);

    expect(shape(next)).toEqual([['page+doc'], ['data'], ['map']]);
  });
});

describe('closing', () => {
  it('shows the neighbour, and closes the view with its last tab', () => {
    const next = closedTab(shownTab(beside(), 'data'), 'data', TABS);

    expect(next.columns[0].panes[0].shown).toBe('doc');
    expect(shape(closedTab(beside(), 'map', TABS))).toEqual([['page+data+doc']]);
  });

  it('folds a view into its neighbour and keeps every tab', () => {
    expect(shape(folded(stacked(), 'data'))).toEqual([['page+doc'], ['map+data']]);
    expect(shape(folded(beside(), 'map'))).toEqual([['page+data+doc+map']]);
  });
});

describe('sizes', () => {
  it('moves the edge between two views only, and evens them out', () => {
    const wide = pulled(stacked(), stacked().columns[0].id, 0.7);

    expect(wide.columns.map((column) => column.size)).toEqual([0.7, expect.closeTo(0.3)]);
    expect(evened(wide, wide.columns[0].id).columns.map((column) => column.size)).toEqual([0.5, 0.5]);
    expect(pulled(wide, wide.columns[0].id, 5).columns[1].size).toBeGreaterThan(0.1);
  });

  it('gives each view its place in the area', () => {
    expect(rectsOf(stacked()).map(({ x, y, w, h }) => [x, y, w, h])).toEqual([[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]]);
  });
});

describe('narrow windows', () => {
  it('shows one view with every tab, and keeps the split for later', () => {
    expect(fits(stacked(), { w: 400, h: 800 })).toBe(false);
    expect(fits(stacked(), { w: 900, h: 800 })).toBe(true);
    expect(shape(narrowed(stacked(), TABS, 'data'))).toEqual([['page+map+data+doc']]);
    expect(narrowed(stacked(), TABS, 'data').columns[0].panes[0].shown).toBe('data');
  });
});

describe('room for one more view', () => {
  const room = { w: 500, h: 400 };

  it('counts the views there would be, without the one that moves away', () => {
    expect(hasRoom(start(), { beside: 'page', drop: Drop.Right }, room)).toBe(true);
    expect(hasRoom(beside(), { beside: 'page', drop: Drop.Right }, room, 'doc')).toBe(false);
    expect(hasRoom(beside(), { beside: 'page', drop: Drop.Left }, room, 'map')).toBe(true);
    expect(hasRoom(stacked(), { beside: 'map', drop: Drop.Below }, room, 'doc')).toBe(false);
  });
});

describe('which tab holds the canvas', () => {
  const canvas = (id: string) => id === 'page' || id === 'board';

  it('stays on the page while another view is used, and moves only for another canvas', () => {
    expect(leadOf(beside(), canvas, 'page', 'map')).toBe('page');
    const two = placed(oneView(ChatSide.Left, ['page', 'board'], 'page'), 'board', oneView(ChatSide.Left, ['page', 'board'], 'page').columns[0].panes[0].id, Drop.Right);
    expect(leadOf(two, canvas, 'page', 'board')).toBe('board');
  });

  it('goes to what is shown when the page is no longer visible', () => {
    expect(leadOf(shownTab(start(), 'doc'), canvas, 'page', 'doc')).toBe('doc');
  });
});

describe('what was stored', () => {
  it('drops tabs that no longer exist, adopts new ones and shows the lead', () => {
    const next = settled(stacked(), ['page', 'data', 'fresh'], 'page');

    expect(shape(next)).toEqual([['page'], ['data+fresh']]);
    expect(settled(next, ['page', 'data', 'fresh'], 'page')).toBe(next);
  });

  it('opens the split of an older version and ignores what it cannot read', () => {
    expect(shape(fromSplit(TABS, 'page', 'map')!)).toEqual([['page+data+doc'], ['map']]);
    expect(fromSplit(TABS, 'page', 'gone')).toBeNull();
    for (const broken of [null, 7, {}, { v: 1, columns: 'x' }, { v: 1, columns: [{ panes: [null] }] }, { v: 99, columns: [] }]) {
      expect(layoutOf(broken)).toBeNull();
    }
    expect(layoutOf(JSON.parse(JSON.stringify(withChat(stacked(), ChatSide.Right))))).toEqual(withChat(stacked(), ChatSide.Right));
  });
});
