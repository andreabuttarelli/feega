import { ChatSide, Drop } from '../view-places';

export { ChatSide, Drop };

export const LAYOUT_VERSION = 2;

const PANES_VERSION = 1;

export type Pane = { tab: string; size: number };
export type Column = { size: number; panes: Pane[] };
export type Views = { columns: Column[]; focus: string };
export type Group = Views & { id: string };
export type Layout = { v: typeof LAYOUT_VERSION; chat: ChatSide; shown: string; groups: Group[] };
export type PaneRect = { tab: string; x: number; y: number; w: number; h: number };
export type BarEntry = { id: string; group: Group | null; tabs: string[] };
export type Room = { w: number; h: number };
export type Spot = { beside: string; drop: Drop };

export const MIN_VIEW: Room = { w: 240, h: 160 };
export const MAX_COLUMNS = 4;
export const MAX_STACK = 4;

const MIN_SHARE = 0.15;

type Sized = { size: number };

export const tabsOf = (views: Views): string[] => views.columns.flatMap((column) => column.panes.map((pane) => pane.tab));

export const loneView = (tab: string): Views => ({ focus: tab, columns: [{ size: 1, panes: [{ tab, size: 1 }] }] });

export const freshLayout = (shown: string, chat = ChatSide.Left): Layout => ({ v: LAYOUT_VERSION, chat, shown, groups: [] });

export const groupOf = (layout: Layout, tab: string): Group | null => layout.groups.find((group) => tabsOf(group).includes(tab)) ?? null;

export const openGroup = (layout: Layout): Group | null => groupOf(layout, layout.shown);

export const openViews = (layout: Layout): Views => openGroup(layout) ?? loneView(layout.shown);

export const isSplit = (views: Views): boolean => tabsOf(views).length > 1;

export const withChat = (layout: Layout, chat: ChatSide): Layout => ({ ...layout, chat });

export function shownTab(layout: Layout, tab: string): Layout {
  const group = groupOf(layout, tab);
  if (layout.shown === tab && (!group || group.focus === tab)) {
    return layout;
  }

  return { ...layout, shown: tab, groups: layout.groups.map((one) => (one === group ? { ...one, focus: tab } : one)) };
}

const shared = <T extends Sized>(items: T[]): T[] => {
  const total = items.reduce((sum, one) => sum + one.size, 0);

  return items.map((one) => ({ ...one, size: one.size / total }));
};

const kept = <T extends Sized>(before: T[], after: T[]): T[] => (after.length === before.length ? after : shared(after));

function trimmed<T extends Views>(views: T, keeps: (tab: string) => boolean): T {
  const columns = views.columns.flatMap((column) => {
    const panes = column.panes.filter((pane) => keeps(pane.tab));

    return panes.length === 0 ? [] : [{ ...column, panes: kept(column.panes, panes) }];
  });
  const next = { ...views, columns: kept(views.columns, columns) };
  const left = tabsOf(next);

  return left.includes(next.focus) || left.length === 0 ? next : { ...next, focus: left[Math.min(tabsOf(views).indexOf(views.focus), left.length - 1)] };
}

const without = (layout: Layout, keeps: (tab: string) => boolean): Layout => ({ ...layout, groups: layout.groups.map((group) => trimmed(group, keeps)).filter(isSplit) });

function freshId(layout: Layout): string {
  const taken = layout.groups.map((group) => group.id);
  let at = 1;
  while (taken.includes(`group${at}`)) {
    at += 1;
  }

  return `group${at}`;
}

function halved<T extends Sized>(items: T[], at: number, fresh: T, after: boolean): T[] {
  const size = items[at].size / 2;
  const pair = [{ ...items[at], size }, { ...fresh, size }];

  return [...items.slice(0, at), ...(after ? pair : pair.reverse()), ...items.slice(at + 1)];
}

const stacks = (drop: Drop): boolean => drop === Drop.Above || drop === Drop.Below;

function added(views: Views, tab: string, { beside, drop }: Spot): Views {
  const at = views.columns.findIndex((column) => column.panes.some((pane) => pane.tab === beside));
  const pane: Pane = { tab, size: 1 };
  const row = views.columns[at].panes.findIndex((one) => one.tab === beside);
  const columns = stacks(drop)
    ? views.columns.map((column, index) => (index === at ? { ...column, panes: halved(column.panes, row, pane, drop === Drop.Below) } : column))
    : halved(views.columns, at, { size: 1, panes: [pane] }, drop === Drop.Right);

  return { columns, focus: tab };
}

export function joined(layout: Layout, tab: string, beside: string, drop: Drop): Layout {
  if (tab === beside) {
    return layout;
  }
  const home = groupOf(layout, beside);
  const left = trimmed(home ?? loneView(beside), (one) => one !== tab);
  const group: Group = { ...added(left, tab, { beside, drop }), id: home?.id ?? freshId(layout) };
  const others = without({ ...layout, groups: layout.groups.filter((one) => one !== home) }, (one) => one !== tab).groups;

  return { ...layout, shown: tab, groups: [...others, group] };
}

export const separated = (layout: Layout, tab: string): Layout => (groupOf(layout, tab) ? { ...without(layout, (one) => one !== tab), shown: tab } : layout);

export const scattered = (layout: Layout, id: string): Layout => ({ ...layout, groups: layout.groups.filter((group) => group.id !== id) });

export function closedTab(layout: Layout, tab: string, next: string): Layout {
  const group = groupOf(layout, tab);
  const left = without(layout, (one) => one !== tab);
  if (layout.shown !== tab) {
    return left;
  }

  return { ...left, shown: group ? trimmed(group, (one) => one !== tab).focus : next };
}

const paired = <T extends Sized>(items: T[], at: number, share: number): T[] => {
  if (at < 0 || at >= items.length - 1) {
    return items;
  }
  const both = items[at].size + items[at + 1].size;
  const first = Math.min(1 - MIN_SHARE, Math.max(MIN_SHARE, share)) * both;

  return items.map((one, index) => (index === at ? { ...one, size: first } : index === at + 1 ? { ...one, size: both - first } : one));
};

const evenly = <T extends Sized>(items: T[]): T[] => items.map((one) => ({ ...one, size: 1 / items.length }));

type Resize = <T extends Sized>(items: T[], at: number) => T[];

function resized(layout: Layout, tab: string, stacked: boolean, change: Resize): Layout {
  const group = groupOf(layout, tab);
  if (!group) {
    return layout;
  }
  const at = group.columns.findIndex((column) => column.panes.some((pane) => pane.tab === tab));
  const columns = stacked
    ? group.columns.map((column, index) =>
        index === at
          ? {
              ...column,
              panes: change(
                column.panes,
                column.panes.findIndex((pane) => pane.tab === tab)
              )
            }
          : column
      )
    : change(group.columns, at);

  return { ...layout, groups: layout.groups.map((one) => (one === group ? { ...group, columns } : one)) };
}

export const pulled = (layout: Layout, tab: string, stacked: boolean, share: number): Layout => resized(layout, tab, stacked, (items, at) => paired(items, at, share));

export const evened = (layout: Layout, tab: string, stacked: boolean): Layout => resized(layout, tab, stacked, evenly);

export function sizedTo(layout: Layout, tab: string, share: number): Layout {
  const column = groupOf(layout, tab)?.columns.find((one) => one.panes.some((pane) => pane.tab === tab));

  return resized(layout, tab, (column?.panes.length ?? 0) > 1, (items, at) => {
    const last = at === items.length - 1;
    const edge = last ? at - 1 : at;
    const both = items[edge].size + items[edge + 1].size;

    return paired(items, edge, last ? 1 - share / both : share / both);
  });
}

export function rectsOf(views: Views): PaneRect[] {
  let x = 0;

  return views.columns.flatMap((column) => {
    let y = 0;
    const rects = column.panes.map((pane) => {
      const rect = { tab: pane.tab, x, y, w: column.size, h: pane.size };
      y += pane.size;

      return rect;
    });
    x += column.size;

    return rects;
  });
}

export function hasRoom(layout: Layout, { beside, drop }: Spot, room: Room, tab?: string): boolean {
  const { columns } = trimmed(groupOf(layout, beside) ?? loneView(beside), (one) => one !== tab);
  if (stacks(drop)) {
    const count = (columns.find((column) => column.panes.some((pane) => pane.tab === beside))?.panes.length ?? 0) + 1;

    return count <= MAX_STACK && count * MIN_VIEW.h <= room.h;
  }

  return columns.length < MAX_COLUMNS && (columns.length + 1) * MIN_VIEW.w <= room.w;
}

export const fits = (views: Views, room: Room): boolean => views.columns.length * MIN_VIEW.w <= room.w && Math.max(...views.columns.map((column) => column.panes.length)) * MIN_VIEW.h <= room.h;

export function leadOf(views: Views, holds: (tab: string) => boolean, current: string, asked: string): string {
  const visible = tabsOf(views);
  const canvases = visible.filter(holds);

  return [asked, current].find((tab) => canvases.includes(tab)) ?? canvases[0] ?? [current, asked].find((tab) => visible.includes(tab)) ?? views.focus;
}

export function barOf(tabs: string[], layout: Layout): BarEntry[] {
  const seen = new Set<string>();

  return tabs.flatMap((tab) => {
    const group = groupOf(layout, tab);
    const id = group?.id ?? tab;
    if (seen.has(id)) {
      return [];
    }
    seen.add(id);

    return [{ id, group, tabs: group ? tabsOf(group) : [tab] }];
  });
}

export function settled(layout: Layout, tabs: string[], fallback: string): Layout {
  const known = new Set(tabs);
  const gone = layout.groups.some((group) => tabsOf(group).some((tab) => !known.has(tab)));
  const next = gone ? without(layout, (tab) => known.has(tab)) : layout;

  return known.has(next.shown) ? next : { ...next, shown: known.has(fallback) ? fallback : (tabs[0] ?? fallback) };
}

type Raw = Record<string, unknown>;

const textOf = (value: unknown): value is string => typeof value === 'string' && value !== '';
const sizeOf = (value: unknown): number => (typeof value === 'number' && value > 0 && Number.isFinite(value) ? value : 1);
const listOf = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((one) => typeof one === 'object' && one !== null) : []);
const chatOf = (value: unknown): ChatSide => (value === ChatSide.Right ? ChatSide.Right : ChatSide.Left);

function viewsOf(raw: Raw, tabIn: (pane: Raw) => unknown, focus: unknown): Views | null {
  const columns = listOf(raw.columns)
    .slice(0, MAX_COLUMNS)
    .map((column) => {
      const panes = listOf(column.panes)
        .slice(0, MAX_STACK)
        .flatMap((pane): Pane[] => {
          const tab = tabIn(pane);

          return textOf(tab) ? [{ tab, size: sizeOf(pane.size) }] : [];
        });

      return { size: sizeOf(column.size), panes: shared(panes) };
    })
    .filter((column) => column.panes.length > 0);
  const views = { columns: shared(columns), focus: '' };
  const tabs = tabsOf(views);

  return tabs.length > 1 && new Set(tabs).size === tabs.length ? { ...views, focus: tabs.find((tab) => tab === focus) ?? tabs[0] } : null;
}

function fromPanes(raw: Raw): Layout | null {
  const focused = listOf(raw.columns)
    .flatMap((column) => listOf(column.panes))
    .find((pane) => pane.id === raw.focus)?.shown;
  const views = viewsOf(raw, (pane) => pane.shown, focused);

  return views && { ...freshLayout(views.focus, chatOf(raw.chat)), groups: [{ ...views, id: 'group1' }] };
}

export function layoutOf(value: unknown): Layout | null {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Raw;
  if (raw.v === PANES_VERSION) {
    return fromPanes(raw);
  }
  if (raw.v !== LAYOUT_VERSION || !textOf(raw.shown)) {
    return null;
  }
  const groups = listOf(raw.groups).reduce<Group[]>((sound, one, at) => {
    const views = viewsOf(one, (pane) => pane.tab, one.focus);
    const taken = sound.flatMap(tabsOf);

    return !views || tabsOf(views).some((tab) => taken.includes(tab)) ? sound : [...sound, { ...views, id: `group${at + 1}` }];
  }, []);

  return { ...freshLayout(raw.shown, chatOf(raw.chat)), groups };
}

export function fromSplit(tabs: string[], active: string, split: string | null): Layout | null {
  if (split === null || split === active || !tabs.includes(split)) {
    return null;
  }

  return shownTab(joined(freshLayout(active), split, active, Drop.Right), active);
}
