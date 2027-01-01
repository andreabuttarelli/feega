import { Action, DOCK_STATE, Frame, RailMark, WINDOW_STATES, WindowState } from './chat-window-states';
import { DOCK_PX, Edge, MIN_CANVAS_PX, MIN_WINDOW, OVERLAY_BELOW_PX, Side, cascade, clampDock, clampRect, dockedRect, moveBy, raise, resizeRect, type Rect } from './window-geometry';

export { DOCK_PX };

export type ChatWindow = { id: string; slug: string; chat?: string; state: WindowState; back: WindowState; rect: Rect; dockWidth: number };
export type Windows = { list: ChatWindow[]; order: string[]; width: number; preview: boolean };
export type Saved = Omit<Windows, 'width' | 'preview'> & { width?: number; preview?: boolean };
export type Insets = { left: number; right: number };

export const EMPTY: Windows = { list: [], order: [], width: DOCK_PX, preview: true };

export const previewing = (windows: Windows): boolean => windows.preview;

export const withPreview = (windows: Windows, preview: boolean): Windows => ({ ...windows, preview });

const rowOf = (one: ChatWindow) => WINDOW_STATES[one.state];
const find = (windows: Windows, id: string) => windows.list.find((one) => one.id === id);
const allowed = (one: ChatWindow | undefined, action: Action): one is ChatWindow => one !== undefined && rowOf(one).allows.includes(action);

function update(windows: Windows, id: string, next: (one: ChatWindow) => ChatWindow): Windows {
  return { ...windows, list: windows.list.map((one) => (one.id === id ? next(one) : one)) };
}

const raised = (windows: Windows, id: string): Windows => ({ ...windows, order: raise(windows.order, id) });

const insetOf = (windows: Windows, side: Side, except?: string): number =>
  windows.list.filter((one) => one.id !== except && rowOf(one).side === side).reduce((sum, one) => sum + one.dockWidth, 0);

export function canvasInsets(windows: Windows, area: Rect): Insets {
  const covered = area.w < OVERLAY_BELOW_PX || expandedId(windows) !== null;

  return covered ? { left: 0, right: 0 } : { left: insetOf(windows, Side.Left), right: insetOf(windows, Side.Right) };
}

export const frameOf = (one: ChatWindow, area: Rect): Rect | null => {
  const row = rowOf(one);
  if (row.frame === Frame.Free) {
    return one.rect;
  }
  if (row.frame === Frame.Dock && row.side !== Side.None) {
    return dockedRect(row.side, area, one.dockWidth);
  }

  return row.frame === Frame.Screen ? area : null;
};

export const expandedId = (windows: Windows): string | null => windows.list.find((one) => one.state === WindowState.Expanded)?.id ?? null;

export const frontId = (windows: Windows): string | null => windows.order.findLast((id) => rowOf(find(windows, id)!).frame !== Frame.Hidden) ?? null;

export const marks = (windows: Windows): Record<string, RailMark> => Object.fromEntries(windows.list.map((one) => [one.id, rowOf(one).rail]));

function collapsed(windows: Windows): Windows {
  const open = expandedId(windows);

  return open === null ? windows : update(windows, open, (one) => ({ ...one, state: one.back }));
}

const isDock = (state: WindowState): boolean => WINDOW_STATES[state].frame === Frame.Dock;

function relieved(windows: Windows, state: WindowState, except: string): Windows {
  const swap = (one: ChatWindow): ChatWindow => (one.state === state && one.id !== except ? { ...one, back: state, state: WindowState.Minimised } : one);

  return { ...windows, list: windows.list.map(swap) };
}

const made = (windows: Windows, id: string, slug: string, state: WindowState, area: Rect): ChatWindow => ({ id, slug, state, back: DOCK_STATE[Side.Left], rect: cascade(windows.list.length, area), dockWidth: windows.width });

const added = (windows: Windows, one: ChatWindow): Windows => raised({ ...windows, list: [...windows.list, one] }, one.id);

const ofAgent = (windows: Windows, slug: string): ChatWindow[] => windows.list.filter((one) => one.slug === slug);

export const windowOf = (windows: Windows, slug: string): string => windows.order.findLast((id) => find(windows, id)?.slug === slug) ?? slug;

export function open(windows: Windows, slug: string, area: Rect): Windows {
  const id = windowOf(windows, slug);
  const known = find(windows, id);
  if (known) {
    return focus(allowed(known, Action.Restore) ? restore(windows, id) : windows, id);
  }
  if (expandedId(windows) !== null) {
    return added(collapsed(windows), made(windows, id, slug, WindowState.Expanded, area));
  }

  return added(relieved(windows, DOCK_STATE[Side.Left], id), made(windows, id, slug, DOCK_STATE[Side.Left], area));
}

function freeId(windows: Windows, slug: string): string {
  let id = slug;
  for (let copy = 2; find(windows, id); copy++) {
    id = `${slug}~${copy}`;
  }

  return id;
}

type Spot = Pick<ChatWindow, 'state' | 'dockWidth'>;

function freeSpot(windows: Windows, area: Rect): Spot {
  const taken = (side: Side) => windows.list.some((one) => rowOf(one).side === side);
  if (!taken(Side.Left)) {
    return { state: WindowState.DockedLeft, dockWidth: clampDock(windows.width, insetOf(windows, Side.Right), area) };
  }
  const left = insetOf(windows, Side.Left);
  if (taken(Side.Right) || area.w - left - MIN_WINDOW.w < MIN_CANVAS_PX) {
    return { state: WindowState.Floating, dockWidth: windows.width };
  }

  return { state: WindowState.DockedRight, dockWidth: clampDock(windows.width, left, area) };
}

function canvasOf(windows: Windows, area: Rect): Rect {
  const left = insetOf(windows, Side.Left);
  const w = area.w - left - insetOf(windows, Side.Right);

  return w < MIN_WINDOW.w ? area : { ...area, x: area.x + left, w };
}

export function beside(windows: Windows, slug: string, area: Rect): Windows {
  const full = expandedId(windows);
  const base = full === null ? windows : collapse(windows, full);
  const spot = freeSpot(base, area);
  const floating = base.list.filter((one) => one.state === WindowState.Floating).length;
  const state = full === null ? spot.state : WindowState.Expanded;

  return added(base, { id: freeId(base, slug), slug, state, back: spot.state, dockWidth: spot.dockWidth, rect: cascade(floating, canvasOf(base, area)) });
}

function reopened(windows: Windows, one: ChatWindow, area: Rect): Windows {
  const sibling = windows.list.some((other) => other.slug === one.slug && other.id !== one.id && other.state === one.back);
  if (!sibling || !isDock(one.back)) {
    return restore(windows, one.id);
  }

  return raised(update(windows, one.id, (each) => ({ ...each, ...freeSpot(windows, area) })), one.id);
}

export function pick(windows: Windows, slug: string, area: Rect): Windows {
  const own = ofAgent(windows, slug);
  if (own.length < 2 || expandedId(windows) !== null) {
    const id = windowOf(windows, slug);

    return frontId(windows) === id ? minimise(windows, id) : open(windows, slug, area);
  }
  const hidden = own.filter((one) => one.state === WindowState.Minimised);
  if (hidden.length > 0) {
    return hidden.reduce((next, one) => reopened(next, one, area), windows);
  }
  if (find(windows, frontId(windows)!)?.slug === slug) {
    return own.reduce((next, one) => minimise(next, one.id), windows);
  }

  return focus(windows, windowOf(windows, slug));
}

export function holding(windows: Windows, chatOf: (id: string) => string | null): Windows {
  const moved = windows.list.some((one) => (chatOf(one.id) ?? one.chat) !== one.chat);

  return moved ? { ...windows, list: windows.list.map((one) => ({ ...one, chat: chatOf(one.id) ?? one.chat })) } : windows;
}

export function focus(windows: Windows, id: string): Windows {
  const target = find(windows, id);
  if (!target) {
    return windows;
  }
  const open = expandedId(windows);
  if (open === null || open === id) {
    return raised(windows, id);
  }

  return raised(expand(collapsed(windows), id), id);
}

export function minimise(windows: Windows, id: string): Windows {
  if (!allowed(find(windows, id), Action.Minimise)) {
    return windows;
  }

  return update(windows, id, (one) => ({ ...one, back: one.state, state: WindowState.Minimised }));
}

export function restore(windows: Windows, id: string): Windows {
  if (!allowed(find(windows, id), Action.Restore)) {
    return windows;
  }

  const target = find(windows, id)!.back;
  const base = isDock(target) ? relieved(windows, target, id) : windows;

  const width = isDock(target) ? windows.width : find(windows, id)!.dockWidth;

  return raised(update(base, id, (one) => ({ ...one, state: one.back, dockWidth: width })), id);
}

export function expand(windows: Windows, id: string): Windows {
  if (!allowed(find(windows, id), Action.Expand)) {
    return windows;
  }

  return raised(update(collapsed(windows), id, (one) => ({ ...one, back: one.state, state: WindowState.Expanded })), id);
}

export function collapse(windows: Windows, id: string): Windows {
  if (!allowed(find(windows, id), Action.Collapse)) {
    return windows;
  }

  const target = find(windows, id)!.back;
  const base = isDock(target) ? relieved(windows, target, id) : windows;

  return update(base, id, (one) => ({ ...one, state: one.back }));
}

export function close(windows: Windows, id: string): Windows {
  return { ...windows, list: windows.list.filter((one) => one.id !== id), order: windows.order.filter((one) => one !== id) };
}

export function move(windows: Windows, id: string, dx: number, dy: number, area: Rect): Windows {
  const one = find(windows, id);
  if (!allowed(one, Action.Move) || rowOf(one).frame !== Frame.Free) {
    return windows;
  }

  return update(windows, id, (each) => ({ ...each, rect: moveBy(each.rect, dx, dy, area) }));
}

export function resize(windows: Windows, id: string, edge: Edge, dx: number, dy: number, area: Rect): Windows {
  const one = find(windows, id);
  if (!allowed(one, Action.Resize)) {
    return windows;
  }
  const row = rowOf(one);
  if (row.frame === Frame.Free) {
    return update(windows, id, (each) => ({ ...each, rect: resizeRect(each.rect, edge, dx, dy, area) }));
  }
  const inner = row.side === Side.Left ? Edge.E : Edge.W;
  if (edge !== inner) {
    return windows;
  }

  return resized(windows, id, one.dockWidth + (row.side === Side.Left ? dx : -dx), area);
}

export function resized(windows: Windows, id: string, width: number, area: Rect): Windows {
  const one = find(windows, id);
  if (!allowed(one, Action.Resize) || rowOf(one).frame !== Frame.Dock) {
    return windows;
  }
  const other = insetOf(windows, rowOf(one).side === Side.Left ? Side.Right : Side.Left);
  const fitted = clampDock(width, other, area);

  return { ...update(windows, id, (each) => ({ ...each, dockWidth: fitted })), width: fitted };
}

export function dock(windows: Windows, id: string, side: Side.Left | Side.Right, area: Rect): Windows {
  if (!allowed(find(windows, id), Action.Dock)) {
    return windows;
  }
  const target = DOCK_STATE[side];
  const freed = relieved(windows, target, id);
  const other = insetOf(freed, side === Side.Left ? Side.Right : Side.Left, id);

  return raised(update(freed, id, (one) => ({ ...one, state: target, dockWidth: clampDock(windows.width, other, area) })), id);
}

export function float(windows: Windows, id: string, at: { x: number; y: number }, area: Rect): Windows {
  const one = find(windows, id);
  if (!allowed(one, Action.Move) || rowOf(one).frame !== Frame.Dock) {
    return windows;
  }
  const rect = clampRect({ x: at.x, y: at.y, w: one.dockWidth, h: one.rect.h }, area);

  return raised(update(windows, id, (each) => ({ ...each, state: WindowState.Floating, rect })), id);
}

export function change(windows: Windows, area: Rect, clear: Rect = area): Windows {
  return { ...windows, width: clampDock(windows.width, 0, clear), list: windows.list.map((one) => ({ ...one, rect: clampRect(one.rect, area), dockWidth: clampDock(one.dockWidth, 0, clear) })) };
}

export function forget(windows: Windows, keep: string[]): Windows {
  const list = windows.list.filter((one) => keep.includes(one.slug));

  return { ...windows, list, order: windows.order.filter((id) => list.some((one) => one.id === id)) };
}

export const savedOf = (windows: Windows): Windows => JSON.parse(JSON.stringify(windows));

const STATES = Object.values(WindowState) as string[];
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function sound(value: unknown): value is ChatWindow {
  const one = value as ChatWindow | null;
  const rect = one?.rect;

  return typeof one?.slug === 'string' && STATES.includes(one.state) && STATES.includes(one.back) && number(one.dockWidth) && number(rect?.x) && number(rect?.y) && number(rect?.w) && number(rect?.h);
}

export function restoredFrom(saved: Saved | undefined, area: Rect, clear: Rect = area): Windows {
  const list = (saved?.list ?? []).filter(sound).map((one) => ({ ...one, id: one.id ?? one.slug }));
  const ids = list.map((one) => one.id);
  const order = [...(saved?.order ?? []).filter((id) => ids.includes(id)), ...ids.filter((id) => !(saved?.order ?? []).includes(id))];

  return change({ list, order, width: number(saved?.width) ? saved.width : DOCK_PX, preview: saved?.preview !== false }, area, clear);
}

export function releasable(windows: Windows, live: string[], cap: number): string[] {
  const idle = windows.order.filter((id) => live.includes(id) && find(windows, id)?.state === WindowState.Minimised);

  return idle.slice(0, Math.max(0, live.length - cap));
}
