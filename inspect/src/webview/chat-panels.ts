import type { ChatRow } from '../messages';
import { PanelMode } from '../agents/show-steps';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { FLOAT_MIN } from './chat-float';
import { Edge, resizeRect } from './window-geometry';
import { chatSeed } from './chat-seed';

export { PanelMode };

export enum PanelSide {
  Left = 'left',
  Right = 'right'
}

export enum ChatOrder {
  Before = 'before',
  After = 'after'
}

export type Point = { x: number; y: number };
export type Panel = { key: number; chat: string; mode: PanelMode; side: PanelSide; at: Point | null; width?: number; height?: number; order?: ChatOrder };
export type Panels = { panels: Panel[] };
export type Viewport = { w: number; h: number; main: { x: number; w: number; side: PanelSide }; left?: number; noStage?: boolean };
export type PanelRect = { x: number; y: number; w: number; h: number; docked: boolean };
export type Insets = { left: number; right: number };
export type Arrangement = { chat: string; close?: boolean; mode?: PanelMode; side?: PanelSide; x?: number; y?: number };

export const DOCKED_MAX = 2;
export const PANEL_WIDTH = 380;
export const PANEL_MIN = 300;
export const STAGE_MIN = 420;
export const EDGE = 8;
export const RAIL_PX = 52;

const EXTRA_DOCKED = DOCKED_MAX - 1;
const OVERLAY_HEIGHT = 640;
const CASCADE = 28;

export const EMPTY_PANELS: Panels = { panels: [] };

const PANEL_MODES = new Set<string>(Object.values(PanelMode));
const PANEL_SIDES = new Set<string>(Object.values(PanelSide));
const OUTER_ORDER = { [PanelSide.Left]: ChatOrder.Before, [PanelSide.Right]: ChatOrder.After };
const numberValue = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function panelsOf(value: unknown): Panels | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const raw = (value as { panels?: unknown }).panels;
  if (!Array.isArray(raw)) {
    return null;
  }
  const panels = raw.flatMap((entry): Panel[] => {
    if (typeof entry !== 'object' || entry === null) {
      return [];
    }
    const one = entry as Record<string, unknown>;
    const key = one.key;
    const chat = one.chat;
    const mode = one.mode;
    const side = one.side;
    if (!numberValue(key) || typeof chat !== 'string' || typeof mode !== 'string' || !PANEL_MODES.has(mode) || typeof side !== 'string' || !PANEL_SIDES.has(side)) {
      return [];
    }
    const point = one.at as Record<string, unknown> | null;
    const px = point?.x;
    const py = point?.y;
    const at = numberValue(px) && numberValue(py) ? { x: px, y: py } : null;
    const rawWidth = one.width;
    const width = numberValue(rawWidth) && rawWidth > 0 ? rawWidth : undefined;

    const order = Object.values(ChatOrder).find((each) => each === one.order);

    return [{ key, chat, mode: mode as PanelMode, side: side as PanelSide, at, ...(width !== undefined && { width }), ...(order && { order }) }];
  });

  return { panels };
}

const clamp = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), Math.max(low, high));

export const forgetChat = (layout: Panels, chat: string): Panels => ({ panels: layout.panels.filter((one) => one.chat !== chat) });

export function onePlace(layout: Panels, main: string | null): Panels {
  const panels = layout.panels.filter((one, at) => one.chat !== main && layout.panels.findIndex((other) => other.chat === one.chat) === at);

  return panels.length === layout.panels.length ? layout : { panels };
}

export const retarget = (layout: Panels, key: number, chat: string): Panels => change(layout, key, (panel) => ({ ...panel, chat }));

export const faceSeed = (chat: string | null): string => (chat === null ? QUICK_ASK_SLUG : chatSeed(chat));

export function searchChats(chats: ChatRow[], query: string): ChatRow[] {
  const needle = query.trim().toLowerCase();

  return chats.filter((one) => !one.parent && `${one.name ?? ''} ${one.title} ${one.last ?? ''}`.toLowerCase().includes(needle)).sort((a, b) => b.updatedAt - a.updatedAt);
}

const change = (layout: Panels, key: number, edit: (panel: Panel) => Panel): Panels => ({ ...layout, panels: layout.panels.map((one) => (one.key === key ? edit(one) : one)) });

export function front(layout: Panels, key: number): Panels {
  const panel = layout.panels.find((one) => one.key === key);
  if (!panel || layout.panels.at(-1) === panel) {
    return layout;
  }

  return { ...layout, panels: [...layout.panels.filter((one) => one !== panel), panel] };
}

export function open(layout: Panels, chat: string): Panels {
  const shown = layout.panels.find((one) => one.chat === chat);
  if (shown) {
    return front(layout, shown.key);
  }

  const key = Math.max(0, ...layout.panels.map((one) => one.key)) + 1;
  const panel: Panel = { key, chat, mode: PanelMode.Overlay, side: PanelSide.Left, at: null };

  return { ...layout, panels: [...layout.panels, panel] };
}

export const close = (layout: Panels, key: number): Panels => ({ ...layout, panels: layout.panels.filter((one) => one.key !== key) });

export const canDock = (layout: Panels): boolean => layout.panels.filter((one) => one.mode === PanelMode.Docked).length < EXTRA_DOCKED;

export function setMode(layout: Panels, key: number, mode: PanelMode): Panels {
  if (mode === PanelMode.Docked && !canDock(layout)) {
    return layout;
  }

  return change(layout, key, ({ order, ...panel }) => ({ ...panel, mode, at: null, ...(mode === PanelMode.Docked && { order: ChatOrder.After }) }));
}

export function leadRedocked(layout: Panels): Panels {
  if (!layout.panels.some((one) => one.mode === PanelMode.Docked)) {
    return layout;
  }

  return { ...layout, panels: layout.panels.map((one) => (one.mode === PanelMode.Docked ? { ...one, order: ChatOrder.Before } : one)) };
}

export const setSide = (layout: Panels, key: number, side: PanelSide): Panels => change(layout, key, (panel) => ({ ...panel, side, at: null }));

export const move = (layout: Panels, key: number, at: Point): Panels => change(front(layout, key), key, (panel) => ({ ...panel, at }));

const widthOf = (panel: Panel): number => panel.width ?? PANEL_WIDTH;
const heightOf = (panel: Panel): number => panel.height ?? OVERLAY_HEIGHT;
const minWidth = (mode: PanelMode): number => (mode === PanelMode.Docked ? PANEL_MIN : FLOAT_MIN.w);
const clampHeight = (height: number, view: Viewport): number => clamp(height, FLOAT_MIN.h, view.h - EDGE * 2);

const leftOf = (view: Viewport): number => view.left ?? RAIL_PX;

const spanOf = (view: Viewport) => ({ left: view.main.side === PanelSide.Left ? view.main.x + view.main.w : leftOf(view), right: view.main.side === PanelSide.Right ? view.main.x : view.w });

const freeWidth = (view: Viewport): number => view.w - leftOf(view) - EDGE;

const maxDocked = (view: Viewport): number => {
  if (view.noStage) {
    return view.w - leftOf(view) - EDGE * 2 - STAGE_MIN;
  }
  const span = spanOf(view);

  return span.right - span.left - EDGE - STAGE_MIN;
};

const fitsDocked = (view: Viewport, width: number): boolean => maxDocked(view) >= width;

const clampWidth = (width: number, mode: PanelMode, view: Viewport): number => clamp(width, minWidth(mode), mode === PanelMode.Docked ? maxDocked(view) : freeWidth(view));

export function resize(layout: Panels, key: number, width: number, view: Viewport, at?: Point, height?: number): Panels {
  const panel = layout.panels.find((one) => one.key === key);
  if (!panel) {
    return layout;
  }
  const mode = at ? PanelMode.Overlay : panel.mode;
  const next = Math.round(clampWidth(width, mode, view));
  const nextHeight = height === undefined ? panel.height : Math.round(clampHeight(height, view));

  return change(layout, key, (one) => ({ ...one, mode, width: next, ...(nextHeight === undefined ? {} : { height: nextHeight }), ...(at ? { at } : {}) }));
}

export function resizePanel(layout: Panels, key: number, start: PanelRect, edge: Edge, dx: number, dy: number, view: Viewport): Panels {
  if (start.docked) {
    if (edge !== Edge.E && edge !== Edge.W) {
      return layout;
    }
    const delta = edge === Edge.E ? dx : -dx;
    return resize(layout, key, start.w + delta, view);
  }
  const area = { x: leftOf(view), y: EDGE, w: freeWidth(view), h: view.h - EDGE * 2 };
  const next = resizeRect(start, edge, dx, dy, area, FLOAT_MIN);

  return resize(layout, key, next.w, view, { x: next.x, y: next.y }, next.h);
}

function dockedX(side: PanelSide, width: number, view: Viewport): number {
  const span = spanOf(view);
  if (side !== PanelSide.Left) {
    return span.right - width - EDGE;
  }

  return view.main.side === side ? span.left + EDGE : leftOf(view);
}

const isOuter = (panel: Panel, view: Viewport): boolean => !view.noStage && view.main.w > 0 && panel.side === view.main.side && panel.order === OUTER_ORDER[view.main.side];

const edgeX = (side: PanelSide, width: number, { main }: Viewport): number => (side === PanelSide.Left ? main.x : main.x + main.w - width);

export function placeChats(layout: Panels, view: Viewport): { rects: Map<number, PanelRect>; insets: Insets; outer: number; stage: { x: number; w: number } } {
  const span = spanOf(view);
  const rects = new Map<number, PanelRect>();
  const insets = { left: 0, right: 0 };
  let outer = 0;
  const widths = layout.panels.map((panel) => Math.min(Math.max(widthOf(panel), minWidth(panel.mode)), freeWidth(view)));
  const docked = layout.panels.map((panel, at) => panel.mode === PanelMode.Docked && fitsDocked(view, widths[at]));

  layout.panels.forEach((panel, at) => {
    if (!docked[at]) {
      return;
    }
    const w = widths[at];
    if (isOuter(panel, view)) {
      rects.set(panel.key, { x: edgeX(panel.side, w, view), y: EDGE, w, h: view.h - EDGE * 2, docked: true });
      outer += w + EDGE;
      return;
    }
    const x = view.noStage ? (view.main.side === PanelSide.Left ? view.w - w - EDGE : leftOf(view)) : dockedX(panel.side, w, view);
    rects.set(panel.key, { x, y: EDGE, w, h: view.h - EDGE * 2, docked: true });
    const side = view.noStage ? (view.main.side === PanelSide.Left ? PanelSide.Right : PanelSide.Left) : panel.side;
    insets[side] += w + EDGE;
  });

  const taken = { ...insets, [view.main.side]: insets[view.main.side] + outer };

  layout.panels.forEach((panel, at) => {
    if (docked[at]) {
      return;
    }
    const w = widths[at];
    const h = Math.min(Math.max(heightOf(panel), FLOAT_MIN.h), view.h - EDGE * 2);
    const step = (panel.key - 1) * CASCADE;
    const home = { x: panel.side === PanelSide.Left ? span.left + taken.left + EDGE * 2 + step : span.right - taken.right - w - EDGE * 2 - step, y: view.h - h - EDGE - (at * CASCADE) / 2 };
    const wanted = panel.at ?? home;
    rects.set(panel.key, { x: clamp(wanted.x, leftOf(view), view.w - w - EDGE), y: clamp(wanted.y, EDGE, view.h - h - EDGE), w, h, docked: false });
  });

  const pushed = view.main.side === PanelSide.Left ? outer : 0;

  return { rects, insets, outer, stage: { x: span.left + insets.left + pushed, w: span.right - insets.right - span.left - insets.left - outer } };
}

export const rectsOf = (layout: Panels, view: Viewport): Map<number, PanelRect> => placeChats(layout, view).rects;

export function openBeside(layout: Panels, chat: string, side: PanelSide = PanelSide.Left): Panels {
  const opened = open(layout, chat);
  const key = opened.panels.find((one) => one.chat === chat)!.key;

  const beside = setMode(setSide(opened, key, side), key, PanelMode.Docked);
  const shown = layout.panels.find((one) => one.chat === chat);

  return shown?.mode === PanelMode.Docked ? beside : change(beside, key, ({ order, ...panel }) => panel);
}

export function dropPanel(layout: Panels, key: number, side: PanelSide | null, at: Point): Panels {
  const floated = setMode(layout, key, PanelMode.Overlay);
  if (side !== null && canDock(floated)) {
    return setMode(setSide(floated, key, side), key, PanelMode.Docked);
  }

  return move(floated, key, at);
}

export function dockHint(layout: Panels, key: number, side: PanelSide | null, at: Point, view: Viewport): PanelRect | null {
  const landed = rectsOf(dropPanel(layout, key, side, at), view).get(key)!;

  return landed.docked ? landed : null;
}

function arrangeOne(layout: Panels, wanted: Arrangement, held: ReadonlySet<number>): Panels {
  const shown = layout.panels.find((one) => one.chat === wanted.chat);
  if (shown && held.has(shown.key)) {
    return layout;
  }
  if (wanted.close) {
    return shown ? close(layout, shown.key) : layout;
  }

  const opened = shown ? layout : open(layout, wanted.chat);
  const key = opened.panels.find((one) => one.chat === wanted.chat)!.key;
  const sided = wanted.side ? setSide(opened, key, wanted.side) : opened;
  const moded = wanted.mode ? setMode(sided, key, wanted.mode) : sided;
  if (wanted.x === undefined || wanted.y === undefined) {
    return moded;
  }

  return change(moded, key, (panel) => ({ ...panel, at: { x: wanted.x!, y: wanted.y! } }));
}

export const arrange = (layout: Panels, wanted: Arrangement[], held: ReadonlySet<number>): Panels => wanted.reduce((next, one) => arrangeOne(next, one, held), layout);

export type ChatStep = { target?: string; value?: string; mode?: string; on?: boolean; x?: number; y?: number };
export type Arranged = { layout: Panels; problem: string | null };

const NAMES_SHOWN = 10;

function refusal(layout: Panels, chat: ChatRow, step: ChatStep, held: ReadonlySet<number>): string | null {
  const shown = layout.panels.find((one) => one.chat === chat.id);
  if (shown && held.has(shown.key)) {
    return 'the person is using that panel, leave it where it is';
  }
  if (step.mode === PanelMode.Docked && shown?.mode !== PanelMode.Docked && !canDock(layout)) {
    return 'two chats are docked already, use overlay';
  }

  return null;
}

export function arranged(layout: Panels, chats: ChatRow[], step: ChatStep, held: ReadonlySet<number>): Arranged {
  const top = searchChats(chats, '');
  const wanted = step.target!.toLowerCase();
  const chat = top.find((one) => one.id === step.target) ?? top.find((one) => one.title.toLowerCase() === wanted);
  if (!chat) {
    return { layout, problem: `no chat ${step.target}, the chats are: ${top.slice(0, NAMES_SHOWN).map((one) => one.title).join(', ')}` };
  }

  const problem = refusal(layout, chat, step, held);
  if (problem) {
    return { layout, problem };
  }

  const side = Object.values(PanelSide).find((one) => one === step.value);
  const mode = Object.values(PanelMode).find((one) => one === step.mode);

  return { layout: arrange(layout, [{ chat: chat.id, close: step.on === false, side, mode, x: step.x, y: step.y }], held), problem: null };
}
