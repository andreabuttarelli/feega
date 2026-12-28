import type { ChatRow } from '../messages';
import { PanelMode } from '../agents/show-steps';
import { QUICK_ASK_SLUG } from '../agents/agent-def';
import { chatSeed } from './chat-seed';

export { PanelMode };

export enum PanelSide {
  Left = 'left',
  Right = 'right'
}

export type Point = { x: number; y: number };
export type Panel = { key: number; chat: string; mode: PanelMode; side: PanelSide; at: Point | null };
export type Panels = { opened: string[]; panels: Panel[] };
export type Viewport = { w: number; h: number; main: { x: number; w: number; side: PanelSide } };
export type PanelRect = { x: number; y: number; w: number; h: number; docked: boolean };
export type Arrangement = { chat: string; close?: boolean; mode?: PanelMode; side?: PanelSide; x?: number; y?: number };

export const DOCKED_MAX = 2;
export const PANEL_WIDTH = 380;
export const EDGE = 8;

const EXTRA_DOCKED = DOCKED_MAX - 1;
const STAGE_MIN = 420;
const OVERLAY_HEIGHT = 640;
const CASCADE = 28;
const TILES_MAX = 8;
const OPENED_MAX = 20;

export const EMPTY_PANELS: Panels = { opened: [], panels: [] };

const clamp = (value: number, low: number, high: number): number => Math.min(Math.max(value, low), Math.max(low, high));

export const remember = (layout: Panels, chat: string): Panels => (layout.opened.includes(chat) ? layout : { ...layout, opened: [...layout.opened, chat].slice(-OPENED_MAX) });

export const forgetChat = (layout: Panels, chat: string): Panels => ({ opened: layout.opened.filter((one) => one !== chat), panels: layout.panels.filter((one) => one.chat !== chat) });

export function tilesOf(chats: ChatRow[], opened: string[], current: string | null): ChatRow[] {
  const top = chats.filter((one) => !one.parent);
  const active = top.filter((one) => one.running || one.waiting).map((one) => one.id);
  const ids = [...new Set([...opened, ...(current ? [current] : []), ...active])];

  return ids
    .flatMap((id) => top.find((one) => one.id === id) ?? [])
    .filter((one) => one.title || one.running || one.waiting)
    .slice(0, TILES_MAX);
}

export function faceSeed(chats: ChatRow[], chat: string | null): string {
  const first = chats.filter((one) => !one.parent && (one.slug === null || one.slug === QUICK_ASK_SLUG)).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))[0];

  return chat === null || chat === first?.id ? QUICK_ASK_SLUG : chatSeed(chat);
}

export function searchChats(chats: ChatRow[], query: string): ChatRow[] {
  const needle = query.trim().toLowerCase();

  return chats.filter((one) => !one.parent && `${one.title} ${one.last ?? ''}`.toLowerCase().includes(needle)).sort((a, b) => b.updatedAt - a.updatedAt);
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

  return remember({ ...layout, panels: [...layout.panels, panel] }, chat);
}

export function pick(layout: Panels, key: number, chat: string): Panels {
  const shown = layout.panels.find((one) => one.chat === chat);
  if (shown) {
    return front(layout, shown.key);
  }

  return remember(change(layout, key, (panel) => ({ ...panel, chat })), chat);
}

export const close = (layout: Panels, key: number): Panels => ({ ...layout, panels: layout.panels.filter((one) => one.key !== key) });

export const canDock = (layout: Panels): boolean => layout.panels.filter((one) => one.mode === PanelMode.Docked).length < EXTRA_DOCKED;

export function setMode(layout: Panels, key: number, mode: PanelMode): Panels {
  if (mode === PanelMode.Docked && !canDock(layout)) {
    return layout;
  }

  return change(layout, key, (panel) => ({ ...panel, mode, at: null }));
}

export const setSide = (layout: Panels, key: number, side: PanelSide): Panels => change(layout, key, (panel) => ({ ...panel, side, at: null }));

export const move = (layout: Panels, key: number, at: Point): Panels => change(front(layout, key), key, (panel) => ({ ...panel, at }));

const fitsDocked = (view: Viewport): boolean => view.w - view.main.w - PANEL_WIDTH >= STAGE_MIN;

const spanOf = (view: Viewport) => {
  const mainLeft = view.main.side === PanelSide.Left;

  return { left: mainLeft ? view.main.x + view.main.w : view.main.x, right: mainLeft ? view.w : view.w - view.main.w };
};

export function rectsOf(layout: Panels, view: Viewport): Map<number, PanelRect> {
  const span = spanOf(view);
  const rects = new Map<number, PanelRect>();

  layout.panels.forEach((panel, at) => {
    const onLeft = panel.side === PanelSide.Left;
    const w = Math.min(PANEL_WIDTH, view.w - EDGE * 2);
    if (panel.mode === PanelMode.Docked && fitsDocked(view)) {
      rects.set(panel.key, { x: onLeft ? span.left + EDGE : span.right - w, y: EDGE, w, h: view.h - EDGE * 2, docked: true });
      return;
    }

    const h = Math.min(OVERLAY_HEIGHT, view.h - EDGE * 2);
    const step = (panel.key - 1) * CASCADE;
    const home = { x: onLeft ? span.left + EDGE * 2 + step : span.right - w - EDGE * 2 - step, y: view.h - h - EDGE - (at * CASCADE) / 2 };
    const wanted = panel.at ?? home;
    rects.set(panel.key, { x: clamp(wanted.x, EDGE, view.w - w - EDGE), y: clamp(wanted.y, EDGE, view.h - h - EDGE), w, h, docked: false });
  });

  return rects;
}

export function dockedInsets(layout: Panels, view: Viewport): { left: number; right: number } {
  const rects = rectsOf(layout, view);
  const widthOn = (side: PanelSide) => layout.panels.filter((one) => one.side === side && rects.get(one.key)!.docked).reduce((sum, one) => sum + rects.get(one.key)!.w + EDGE, 0);

  return { left: widthOn(PanelSide.Left), right: widthOn(PanelSide.Right) };
}

export function openBeside(layout: Panels, chat: string): Panels {
  const opened = open(layout, chat);
  const key = opened.panels.find((one) => one.chat === chat)!.key;

  return setMode(opened, key, PanelMode.Docked);
}

export function dropPanel(layout: Panels, key: number, side: PanelSide | null, at: Point): Panels {
  const floated = setMode(layout, key, PanelMode.Overlay);
  if (side !== null && canDock(floated)) {
    return setMode(setSide(floated, key, side), key, PanelMode.Docked);
  }

  return move(floated, key, at);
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
