import { ChatSide, Drop } from '../view-places';

export { ChatSide, Drop };

export const LAYOUT_VERSION = 1;

export type Pane = { id: string; size: number; tabs: string[]; shown: string };
export type Column = { id: string; size: number; panes: Pane[] };
export type Layout = { v: typeof LAYOUT_VERSION; chat: ChatSide; focus: string; columns: Column[] };
export type PaneRect = { pane: Pane; x: number; y: number; w: number; h: number };
export type Room = { w: number; h: number };
export type Spot = { beside: string; drop: Drop };

export const MIN_VIEW: Room = { w: 240, h: 160 };
export const MAX_COLUMNS = 4;
export const MAX_STACK = 4;

const MIN_SHARE = 0.15;

type Sized = { id: string; size: number };

export const panesOf = (layout: Layout): Pane[] => layout.columns.flatMap((column) => column.panes);

export const paneOf = (layout: Layout, tab: string): Pane | null => panesOf(layout).find((pane) => pane.tabs.includes(tab)) ?? null;

export const focusedPane = (layout: Layout): Pane => panesOf(layout).find((pane) => pane.id === layout.focus) ?? panesOf(layout)[0];

export const isSplit = (layout: Layout): boolean => panesOf(layout).length > 1;

export const oneView = (chat: ChatSide, tabs: string[], shown: string): Layout => ({
  v: LAYOUT_VERSION,
  chat,
  focus: 'v1',
  columns: [{ id: 'c1', size: 1, panes: [{ id: 'v1', size: 1, tabs, shown }] }]
});

function freshId(layout: Layout, mark: 'c' | 'v'): string {
  const taken = new Set([...layout.columns, ...panesOf(layout)].map((one) => one.id));
  let at = 1;
  while (taken.has(`${mark}${at}`)) {
    at += 1;
  }

  return `${mark}${at}`;
}

const shared = <T extends Sized>(items: T[]): T[] => {
  const total = items.reduce((sum, one) => sum + one.size, 0);

  return items.map((one) => ({ ...one, size: one.size / total }));
};

const mapPanes = (layout: Layout, change: (pane: Pane) => Pane): Layout => ({ ...layout, columns: layout.columns.map((column) => ({ ...column, panes: column.panes.map(change) })) });

function pruned(layout: Layout): Layout {
  const columns = layout.columns.flatMap((column) => {
    const panes = column.panes.filter((pane) => pane.tabs.length > 0);

    return panes.length === 0 ? [] : [{ ...column, panes: panes.length === column.panes.length ? panes : shared(panes) }];
  });
  const next = { ...layout, columns: columns.length === layout.columns.length ? columns : shared(columns) };

  return { ...next, focus: focusedPane(next).id };
}

const nextTo = (order: string[], tab: string): string | undefined => {
  const rest = order.filter((one) => one !== tab);

  return rest[Math.min(order.indexOf(tab), rest.length - 1)];
};

const without = (layout: Layout, tab: string, order: string[]): Layout =>
  mapPanes(layout, (pane) => {
    if (!pane.tabs.includes(tab)) {
      return pane;
    }
    const inOrder = order.filter((one) => pane.tabs.includes(one));
    const shown = pane.shown === tab ? (nextTo(inOrder.includes(tab) ? inOrder : pane.tabs, tab) ?? tab) : pane.shown;

    return { ...pane, tabs: pane.tabs.filter((one) => one !== tab), shown };
  });

export const withChat = (layout: Layout, chat: ChatSide): Layout => ({ ...layout, chat });

export const focusedOn = (layout: Layout, pane: string): Layout => (layout.focus === pane ? layout : { ...layout, focus: pane });

export function shownTab(layout: Layout, tab: string): Layout {
  const pane = paneOf(layout, tab);
  if (!pane) {
    return layout;
  }

  return { ...mapPanes(layout, (one) => (one === pane ? { ...one, shown: tab } : one)), focus: pane.id };
}

export const closedTab = (layout: Layout, tab: string, order: string[]): Layout => pruned(without(layout, tab, order));

function splitAt<T extends Sized>(items: T[], id: string, fresh: T, after: boolean): T[] {
  return items.flatMap((one) => {
    if (one.id !== id) {
      return [one];
    }
    const half = { ...one, size: one.size / 2 };
    const added = { ...fresh, size: one.size / 2 };

    return after ? [half, added] : [added, half];
  });
}

export function placed(layout: Layout, tab: string, target: string, drop: Drop, order: string[] = panesOf(layout).flatMap((pane) => pane.tabs)): Layout {
  const from = paneOf(layout, tab);
  const column = layout.columns.find((one) => one.panes.some((pane) => pane.id === target));
  if (!from || !column || (from.id === target && (drop === Drop.Middle || from.tabs.length === 1))) {
    return layout;
  }
  const left = without(layout, tab, order);
  if (drop === Drop.Middle) {
    return { ...pruned(mapPanes(left, (pane) => (pane.id === target ? { ...pane, tabs: [...pane.tabs, tab], shown: tab } : pane))), focus: target };
  }

  const pane: Pane = { id: freshId(layout, 'v'), size: 1, tabs: [tab], shown: tab };
  const stacks = drop === Drop.Above || drop === Drop.Below;
  const columns = stacks
    ? left.columns.map((one) => (one.id === column.id ? { ...one, panes: splitAt(one.panes, target, pane, drop === Drop.Below) } : one))
    : splitAt(left.columns, column.id, { id: freshId(layout, 'c'), size: 1, panes: [pane] }, drop === Drop.Right);

  return pruned({ ...left, columns, focus: pane.id });
}

export function folded(layout: Layout, tab: string): Layout {
  const pane = paneOf(layout, tab);
  const column = layout.columns.find((one) => one.panes.some((each) => each === pane));
  if (!pane || !column || !isSplit(layout)) {
    return layout;
  }
  const near = <T,>(items: T[], one: T): T | undefined => items[items.indexOf(one) - 1] ?? items[items.indexOf(one) + 1];
  const home = near(column.panes, pane) ?? near(layout.columns, column)!.panes[0];
  const moved = mapPanes(layout, (one) => (one.id === pane.id ? { ...one, tabs: [] } : one.id === home.id ? { ...one, tabs: [...one.tabs, ...pane.tabs] } : one));

  return { ...pruned(moved), focus: home.id };
}

export const narrowed = (layout: Layout, order: string[], shown: string): Layout => oneView(layout.chat, order, shown);

const pair = <T extends Sized>(items: T[], id: string, share: number): T[] => {
  const at = items.findIndex((one) => one.id === id);
  if (at < 0 || at === items.length - 1) {
    return items;
  }
  const both = items[at].size + items[at + 1].size;
  const first = Math.min(1 - MIN_SHARE, Math.max(MIN_SHARE, share)) * both;

  return items.map((one, index) => (index === at ? { ...one, size: first } : index === at + 1 ? { ...one, size: both - first } : one));
};

const even = <T extends Sized>(items: T[]): T[] => items.map((one) => ({ ...one, size: 1 / items.length }));

const groupChanged = (layout: Layout, id: string, change: <T extends Sized>(items: T[]) => T[]): Layout =>
  layout.columns.some((column) => column.id === id)
    ? { ...layout, columns: change(layout.columns) }
    : { ...layout, columns: layout.columns.map((column) => (column.panes.some((pane) => pane.id === id) ? { ...column, panes: change(column.panes) } : column)) };

export const pulled = (layout: Layout, id: string, share: number): Layout => groupChanged(layout, id, (items) => pair(items, id, share));

export const evened = (layout: Layout, id: string): Layout => groupChanged(layout, id, even);

export function sizedTo(layout: Layout, tab: string, share: number): Layout {
  const pane = paneOf(layout, tab);
  const column = layout.columns.find((one) => one.panes.some((each) => each === pane));
  if (!pane || !column) {
    return layout;
  }
  const items: Sized[] = column.panes.length > 1 ? column.panes : layout.columns;
  const at = items.findIndex((one) => one.id === (column.panes.length > 1 ? pane.id : column.id));
  if (items.length < 2) {
    return layout;
  }
  const last = at === items.length - 1;
  const edge = last ? at - 1 : at;
  const both = items[edge].size + items[edge + 1].size;

  return pulled(layout, items[edge].id, last ? 1 - share / both : share / both);
}

export function rectsOf(layout: Layout): PaneRect[] {
  let x = 0;

  return layout.columns.flatMap((column) => {
    let y = 0;
    const rects = column.panes.map((pane) => {
      const rect = { pane, x, y, w: column.size, h: pane.size };
      y += pane.size;

      return rect;
    });
    x += column.size;

    return rects;
  });
}

export function sideSpot(layout: Layout, tab: string): Spot {
  const at = layout.columns.findIndex((column) => column.panes.some((pane) => pane.tabs.includes(tab)));
  const next = layout.columns[at + 1]?.panes[0];

  return next ? { beside: next.shown, drop: Drop.Middle } : { beside: tab, drop: Drop.Right };
}

export function hasRoom(layout: Layout, { beside, drop }: Spot, room: Room, tab?: string): boolean {
  const column = layout.columns.find((one) => one.panes.some((pane) => pane.tabs.includes(beside)));
  if (!column || drop === Drop.Middle) {
    return column !== undefined;
  }
  const from = tab === undefined ? null : paneOf(layout, tab);
  const leaving = from?.tabs.length === 1 ? from : null;
  if (drop === Drop.Above || drop === Drop.Below) {
    const count = column.panes.filter((pane) => pane !== leaving).length + 1;

    return count <= MAX_STACK && count * MIN_VIEW.h <= room.h;
  }
  const count = layout.columns.filter((one) => one.panes.some((pane) => pane !== leaving)).length + 1;

  return count <= MAX_COLUMNS && count * MIN_VIEW.w <= room.w;
}

export const fits = (layout: Layout, room: Room): boolean => layout.columns.length * MIN_VIEW.w <= room.w && Math.max(...layout.columns.map((column) => column.panes.length)) * MIN_VIEW.h <= room.h;

export function leadOf(layout: Layout, holds: (tab: string) => boolean, current: string, asked: string): string {
  const visible = panesOf(layout).map((pane) => pane.shown);
  const canvases = visible.filter(holds);

  return [asked, current].find((tab) => canvases.includes(tab)) ?? canvases[0] ?? [current, asked].find((tab) => visible.includes(tab)) ?? focusedPane(layout).shown;
}

export function settled(layout: Layout, tabs: string[], lead: string): Layout {
  const known = new Set(tabs);
  const placedTabs = new Set(panesOf(layout).flatMap((pane) => pane.tabs));
  const added = tabs.filter((tab) => !placedTabs.has(tab));
  const home = paneOf(layout, lead);
  const right = added.length === 0 && placedTabs.size === tabs.length && (!home || home.shown === lead);
  if (right) {
    return layout;
  }
  const focus = focusedPane(layout).id;
  const next = mapPanes(layout, (pane) => {
    const kept = [...pane.tabs.filter((tab) => known.has(tab)), ...(pane.id === focus ? added : [])];
    const shown = kept.includes(lead) ? lead : kept.includes(pane.shown) ? pane.shown : (kept[0] ?? pane.shown);

    return { ...pane, tabs: kept, shown };
  });

  return panesOf(next).some((pane) => pane.tabs.length > 0) ? pruned(next) : oneView(layout.chat, tabs, lead);
}

const textOf = (value: unknown): value is string => typeof value === 'string' && value !== '';
const sizeOf = (value: unknown): number => (typeof value === 'number' && value > 0 && Number.isFinite(value) ? value : 1);
const listOf = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((one) => typeof one === 'object' && one !== null) : []);

export function layoutOf(raw: unknown): Layout | null {
  const saved = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  if (saved.v !== LAYOUT_VERSION) {
    return null;
  }
  const seen = new Set<string>();
  const once = (value: unknown): value is string => textOf(value) && !seen.has(value) && seen.add(value) !== undefined;
  const columns = listOf(saved.columns)
    .slice(0, MAX_COLUMNS)
    .map((column, at): Column => {
      const panes = listOf(column.panes)
        .slice(0, MAX_STACK)
        .map((pane, row): Pane => {
          const tabs = Array.isArray(pane.tabs) ? pane.tabs.filter(once) : [];

          return { id: textOf(pane.id) ? pane.id : `v${at}-${row}`, size: sizeOf(pane.size), tabs, shown: tabs.find((tab) => tab === pane.shown) ?? tabs[0] ?? '' };
        });

      return { id: textOf(column.id) ? column.id : `c${at}`, size: sizeOf(column.size), panes };
    });
  const ids = [...columns, ...columns.flatMap((column) => column.panes)].map((one) => one.id);
  if (seen.size === 0 || new Set(ids).size !== ids.length) {
    return null;
  }
  const kept = columns.filter((column) => column.panes.some((pane) => pane.tabs.length > 0));
  const shares = shared(kept).map((column) => ({ ...column, panes: shared(column.panes) }));

  return pruned({ v: LAYOUT_VERSION, chat: saved.chat === ChatSide.Right ? ChatSide.Right : ChatSide.Left, focus: textOf(saved.focus) ? saved.focus : '', columns: shares });
}

export function fromSplit(tabs: string[], active: string, split: string | null): Layout | null {
  if (split === null || split === active || !tabs.includes(split)) {
    return null;
  }
  const one = oneView(ChatSide.Left, tabs, active);

  return focusedOn(placed(one, split, one.focus, Drop.Right), one.focus);
}
