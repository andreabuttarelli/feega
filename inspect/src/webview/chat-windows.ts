import { Action, DOCK_STATE, Frame, RailMark, WINDOW_STATES, WindowState } from './chat-window-states';
import { floatingZ, ChatZ } from './chat-stack';
import { DOCK_PX, Edge, OVERLAY_BELOW_PX, Side, cascade, clampDock, clampRect, dockedRect, moveBy, raise, resizeRect, type Rect } from './window-geometry';

export { DOCK_PX };

export type ChatWindow = { slug: string; state: WindowState; back: WindowState; rect: Rect; dockWidth: number; chat: string | null };
export type Windows = { list: ChatWindow[]; order: string[]; width: number; preview: boolean };
export type Saved = Omit<Windows, 'width' | 'preview'> & { width?: number; preview?: boolean };
export type Insets = { left: number; right: number };

export const EMPTY: Windows = { list: [], order: [], width: DOCK_PX, preview: true };

export const previewing = (windows: Windows): boolean => windows.preview;

export const withPreview = (windows: Windows, preview: boolean): Windows => ({ ...windows, preview });

const rowOf = (one: ChatWindow) => WINDOW_STATES[one.state];
const find = (windows: Windows, slug: string) => windows.list.find((one) => one.slug === slug);
const allowed = (one: ChatWindow | undefined, action: Action): one is ChatWindow => one !== undefined && rowOf(one).allows.includes(action);

function update(windows: Windows, slug: string, next: (one: ChatWindow) => ChatWindow): Windows {
  return { ...windows, list: windows.list.map((one) => (one.slug === slug ? next(one) : one)) };
}

const raised = (windows: Windows, slug: string): Windows => ({ ...windows, order: raise(windows.order, slug) });

const insetOf = (windows: Windows, side: Side, except?: string): number =>
  windows.list.filter((one) => one.slug !== except && rowOf(one).side === side).reduce((sum, one) => sum + one.dockWidth, 0);

export function canvasInsets(windows: Windows, area: Rect): Insets {
  const covered = area.w < OVERLAY_BELOW_PX || expandedSlug(windows) !== null;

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

export const expandedSlug = (windows: Windows): string | null => windows.list.find((one) => one.state === WindowState.Expanded)?.slug ?? null;

export const frontSlug = (windows: Windows): string | null => windows.order.findLast((slug) => rowOf(find(windows, slug)!).frame !== Frame.Hidden) ?? null;

export function stackOf(windows: Windows, slug: string): number {
  const free = windows.order.filter((one) => rowOf(find(windows, one)!).frame === Frame.Free);
  const rank = free.indexOf(slug);

  return rank < 0 ? ChatZ.Window : floatingZ(1 + rank);
}

export const marks = (windows: Windows): Record<string, RailMark> => Object.fromEntries(windows.list.map((one) => [one.slug, rowOf(one).rail]));

function collapsed(windows: Windows): Windows {
  const open = expandedSlug(windows);

  return open === null ? windows : update(windows, open, (one) => ({ ...one, state: one.back }));
}

const isDock = (state: WindowState): boolean => WINDOW_STATES[state].frame === Frame.Dock;

function relieved(windows: Windows, state: WindowState, except: string): Windows {
  const swap = (one: ChatWindow): ChatWindow => (one.state === state && one.slug !== except ? { ...one, back: state, state: WindowState.Minimised } : one);

  return { ...windows, list: windows.list.map(swap) };
}

export function open(windows: Windows, slug: string, area: Rect): Windows {
  const known = find(windows, slug);
  if (known) {
    return focus(allowed(known, Action.Restore) ? restore(windows, slug) : windows, slug);
  }
  const rect = cascade(windows.list.length, area);
  const opening = expandedSlug(windows);
  const state = opening === null ? DOCK_STATE[Side.Left] : WindowState.Expanded;
  const made: ChatWindow = { slug, state, back: DOCK_STATE[Side.Left], rect, dockWidth: windows.width, chat: null };
  const base = opening === null ? relieved(windows, DOCK_STATE[Side.Left], slug) : collapsed(windows);

  return raised({ ...base, list: [...base.list, made] }, slug);
}

export function focus(windows: Windows, slug: string): Windows {
  const target = find(windows, slug);
  if (!target) {
    return windows;
  }
  const open = expandedSlug(windows);
  if (open === null || open === slug) {
    return raised(windows, slug);
  }

  return raised(expand(collapsed(windows), slug), slug);
}

export function minimise(windows: Windows, slug: string): Windows {
  if (!allowed(find(windows, slug), Action.Minimise)) {
    return windows;
  }

  return update(windows, slug, (one) => ({ ...one, back: one.state, state: WindowState.Minimised }));
}

export function restore(windows: Windows, slug: string): Windows {
  if (!allowed(find(windows, slug), Action.Restore)) {
    return windows;
  }

  const target = find(windows, slug)!.back;
  const base = isDock(target) ? relieved(windows, target, slug) : windows;

  const width = isDock(target) ? windows.width : find(windows, slug)!.dockWidth;

  return raised(update(base, slug, (one) => ({ ...one, state: one.back, dockWidth: width })), slug);
}

export function expand(windows: Windows, slug: string): Windows {
  if (!allowed(find(windows, slug), Action.Expand)) {
    return windows;
  }

  return raised(update(collapsed(windows), slug, (one) => ({ ...one, back: one.state, state: WindowState.Expanded })), slug);
}

export function collapse(windows: Windows, slug: string): Windows {
  if (!allowed(find(windows, slug), Action.Collapse)) {
    return windows;
  }

  const target = find(windows, slug)!.back;
  const base = isDock(target) ? relieved(windows, target, slug) : windows;

  return update(base, slug, (one) => ({ ...one, state: one.back }));
}

export function close(windows: Windows, slug: string): Windows {
  return { ...windows, list: windows.list.filter((one) => one.slug !== slug), order: windows.order.filter((one) => one !== slug) };
}

export function move(windows: Windows, slug: string, dx: number, dy: number, area: Rect): Windows {
  const one = find(windows, slug);
  if (!allowed(one, Action.Move) || rowOf(one).frame !== Frame.Free) {
    return windows;
  }

  return update(windows, slug, (each) => ({ ...each, rect: moveBy(each.rect, dx, dy, area) }));
}

export function resize(windows: Windows, slug: string, edge: Edge, dx: number, dy: number, area: Rect): Windows {
  const one = find(windows, slug);
  if (!allowed(one, Action.Resize)) {
    return windows;
  }
  const row = rowOf(one);
  if (row.frame === Frame.Free) {
    return update(windows, slug, (each) => ({ ...each, rect: resizeRect(each.rect, edge, dx, dy, area) }));
  }
  const inner = row.side === Side.Left ? Edge.E : Edge.W;
  if (edge !== inner) {
    return windows;
  }

  return resized(windows, slug, one.dockWidth + (row.side === Side.Left ? dx : -dx), area);
}

export function resized(windows: Windows, slug: string, width: number, area: Rect): Windows {
  const one = find(windows, slug);
  if (!allowed(one, Action.Resize) || rowOf(one).frame !== Frame.Dock) {
    return windows;
  }
  const other = insetOf(windows, rowOf(one).side === Side.Left ? Side.Right : Side.Left);
  const fitted = clampDock(width, other, area);

  return { ...update(windows, slug, (each) => ({ ...each, dockWidth: fitted })), width: fitted };
}

export function dock(windows: Windows, slug: string, side: Side.Left | Side.Right, area: Rect): Windows {
  if (!allowed(find(windows, slug), Action.Dock)) {
    return windows;
  }
  const target = DOCK_STATE[side];
  const freed = relieved(windows, target, slug);
  const other = insetOf(freed, side === Side.Left ? Side.Right : Side.Left, slug);

  return raised(update(freed, slug, (one) => ({ ...one, state: target, dockWidth: clampDock(windows.width, other, area) })), slug);
}

export function float(windows: Windows, slug: string, at: { x: number; y: number }, area: Rect): Windows {
  const one = find(windows, slug);
  if (!allowed(one, Action.Move) || rowOf(one).frame !== Frame.Dock) {
    return windows;
  }
  const rect = clampRect({ x: at.x, y: at.y, w: one.dockWidth, h: one.rect.h }, area);

  return raised(update(windows, slug, (each) => ({ ...each, state: WindowState.Floating, rect })), slug);
}

export function change(windows: Windows, area: Rect, clear: Rect = area): Windows {
  return { ...windows, width: clampDock(windows.width, 0, clear), list: windows.list.map((one) => ({ ...one, rect: clampRect(one.rect, area), dockWidth: clampDock(one.dockWidth, 0, clear) })) };
}

export const forget = (windows: Windows, keep: string[]): Windows => ({ ...windows, list: windows.list.filter((one) => keep.includes(one.slug)), order: windows.order.filter((slug) => keep.includes(slug)) });

export const savedOf = (windows: Windows): Windows => JSON.parse(JSON.stringify(windows));

export function withChat(windows: Windows, slug: string, chat: string): Windows {
  const one = find(windows, slug);
  if (!one || one.chat === chat) {
    return windows;
  }

  return update(windows, slug, (each) => ({ ...each, chat }));
}

export function withoutGone(windows: Windows, known: ReadonlySet<string>): Windows {
  const keep = windows.list.filter((one) => one.chat === null || known.has(one.chat));
  if (keep.length === windows.list.length) {
    return windows;
  }
  const slugs = keep.map((one) => one.slug);

  return { ...windows, list: keep, order: windows.order.filter((slug) => slugs.includes(slug)) };
}

const STATES = Object.values(WindowState) as string[];
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const chatText = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function sound(value: unknown): value is ChatWindow {
  const one = value as ChatWindow | null;
  const rect = one?.rect;

  return typeof one?.slug === 'string' && STATES.includes(one.state) && STATES.includes(one.back) && number(one.dockWidth) && number(rect?.x) && number(rect?.y) && number(rect?.w) && number(rect?.h) && (one.chat === undefined || one.chat === null || typeof one.chat === 'string');
}

const windowOf = (value: unknown): ChatWindow | null => {
  if (!sound(value)) {
    return null;
  }
  const one = value as ChatWindow;
  const rect = one.rect;

  return { slug: one.slug, state: one.state, back: one.back, rect: { x: rect.x, y: rect.y, w: rect.w, h: rect.h }, dockWidth: one.dockWidth, chat: chatText(one.chat) };
};

export function savedWindows(raw: unknown): Saved | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const saved = raw as Record<string, unknown>;
  if (!Array.isArray(saved.list)) {
    return null;
  }
  const list = saved.list.flatMap((one): ChatWindow[] => {
    const found = windowOf(one);

    return found ? [found] : [];
  });
  const slugs = list.map((one) => one.slug);
  const given = Array.isArray(saved.order) ? saved.order.filter((slug): slug is string => typeof slug === 'string' && slugs.includes(slug)) : [];
  const order = [...given, ...slugs.filter((slug) => !given.includes(slug))];
  const width = saved.width;
  const preview = saved.preview;

  return { list, order, ...(number(width) && { width }), ...(typeof preview === 'boolean' && { preview }) };
}

export function restoredFrom(saved: Saved | undefined, area: Rect, clear: Rect = area): Windows {
  const clean = savedWindows(saved);
  const list = clean?.list ?? [];
  const slugs = list.map((one) => one.slug);
  const order = [...(clean?.order ?? []).filter((slug) => slugs.includes(slug)), ...slugs.filter((slug) => !(clean?.order ?? []).includes(slug))];
  const width = clean?.width ?? DOCK_PX;

  return change({ list, order, width, preview: clean?.preview !== false }, area, clear);
}

export function releasable(windows: Windows, live: string[], cap: number): string[] {
  const idle = windows.order.filter((slug) => live.includes(slug) && find(windows, slug)?.state === WindowState.Minimised);

  return idle.slice(0, Math.max(0, live.length - cap));
}
