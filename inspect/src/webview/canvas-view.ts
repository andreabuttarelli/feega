import type { Bounds } from './canvas-layout';

export type CanvasView = { scale: number; x: number; y: number };

export type Point = { x: number; y: number };

export type Viewport = { w: number; h: number };

export const CANVAS_MIN_ZOOM = 0.02;
export const CANVAS_MAX_ZOOM = 4;
const FIT_MAX_ZOOM = 1;
const FIT_PADDING = 80;
const STEP_RATIO = 1.25;
const WHEEL_SPEED = 0.01;
const REAL_SIZE = 1;

const clampScale = (scale: number) => Math.min(Math.max(scale, CANVAS_MIN_ZOOM), CANVAS_MAX_ZOOM);

export function setScale(view: CanvasView, scale: number, at: Point): CanvasView {
  const next = clampScale(scale);
  const ratio = next / view.scale;

  return { scale: next, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio };
}

export const zoomAround = (view: CanvasView, factor: number, at: Point): CanvasView => setScale(view, view.scale * factor, at);

export const centreOf = (viewport: Viewport): Point => ({ x: viewport.w / 2, y: viewport.h / 2 });

export const stepView = (view: CanvasView, direction: 1 | -1, viewport: Viewport): CanvasView => zoomAround(view, direction === 1 ? STEP_RATIO : 1 / STEP_RATIO, centreOf(viewport));

export const actualView = (view: CanvasView, viewport: Viewport): CanvasView => setScale(view, REAL_SIZE, centreOf(viewport));

export type Fingers = readonly [Point, Point];

const middleOf = ([a, b]: Fingers): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

const spanOf = ([a, b]: Fingers): number => Math.hypot(a.x - b.x, a.y - b.y);

export function pinchView(view: CanvasView, from: Fingers, to: Fingers): CanvasView {
  const before = spanOf(from);
  if (before === 0) {
    return view;
  }
  const scale = clampScale(view.scale * (spanOf(to) / before));
  const held = middleOf(from);
  const now = middleOf(to);

  return { scale, x: now.x - ((held.x - view.x) / view.scale) * scale, y: now.y - ((held.y - view.y) / view.scale) * scale };
}

export type CanvasBox = { left: number; top: number; w: number; h: number };

const slid = (was: number, now: number, wasSize: number, nowSize: number) => (was - now) * (was + wasSize - now - nowSize) > 0;

export const heldStill = (view: CanvasView, was: CanvasBox, now: CanvasBox): CanvasView =>
  slid(was.left, now.left, was.w, now.w) || slid(was.top, now.top, was.h, now.h) ? view : panBy(view, was.left - now.left, was.top - now.top);

export const panBy = (view: CanvasView, dx: number, dy: number): CanvasView => ({ ...view, x: view.x + dx, y: view.y + dy });

export type Insets = { top: number; right: number; bottom: number; left: number };

const NARROW_PX = 640;
const NARROW_SHARE = 0.05;
const NARROW_EDGE = 14;

const padded = ({ w }: Viewport): Insets => {
  const side = w < NARROW_PX ? w * NARROW_SHARE + NARROW_EDGE : FIT_PADDING;

  return { top: FIT_PADDING, right: side, bottom: FIT_PADDING, left: side };
};

const measured = (viewport: Viewport): boolean => viewport.w > 0 && viewport.h > 0;

export function fitView(bounds: Bounds, viewport: Viewport, insets: Insets = padded(viewport)): CanvasView {
  if (bounds.width === 0 || bounds.height === 0 || !measured(viewport)) {
    return { scale: 1, x: 0, y: 0 };
  }
  const room = { w: Math.max(viewport.w - insets.left - insets.right, 1), h: Math.max(viewport.h - insets.top - insets.bottom, 1) };
  const scale = Math.min(FIT_MAX_ZOOM, Math.max(CANVAS_MIN_ZOOM, Math.min(room.w / bounds.width, room.h / bounds.height)));

  return { scale, x: insets.left + (room.w - bounds.width * scale) / 2 - bounds.x * scale, y: insets.top + (room.h - bounds.height * scale) / 2 - bounds.y * scale };
}

export const isWhole = (view: CanvasView, viewport: Viewport, box: Bounds, insets: Insets): boolean => {
  const left = view.x + box.x * view.scale;
  const top = view.y + box.y * view.scale;

  return left >= insets.left && top >= insets.top && left + box.width * view.scale <= viewport.w - insets.right && top + box.height * view.scale <= viewport.h - insets.bottom;
};

export const WORKABLE_ZOOM = 0.25;

export function revealView(view: CanvasView, viewport: Viewport, box: Bounds, insets: Insets = padded(viewport), floor = 0): CanvasView {
  if (!measured(viewport) || (isWhole(view, viewport, box, insets) && view.scale >= floor)) {
    return view;
  }

  return fitView(box, viewport, insets);
}

export function showsAny(view: CanvasView, viewport: Viewport, boxes: Bounds[]): boolean {
  if (boxes.length === 0) {
    return true;
  }

  return boxes.some((box) => {
    const left = view.x + box.x * view.scale;
    const top = view.y + box.y * view.scale;

    return left < viewport.w && top < viewport.h && left + box.width * view.scale > 0 && top + box.height * view.scale > 0;
  });
}

const KEPT_ALWAYS = 2;

export function groupBounds(frames: { route: string; x: number; y: number; width: number; height: number }[], route: string, reach: number): Bounds | null {
  const all = frames.filter((frame) => frame.route === route).sort((a, b) => a.y - b.y);
  if (all.length === 0) {
    return null;
  }
  const top0 = all[0].y;
  const own = all.filter((frame, index) => index < KEPT_ALWAYS || frame.y + frame.height - top0 <= reach);
  const left = Math.min(...own.map((frame) => frame.x));
  const top = Math.min(...own.map((frame) => frame.y));

  return { x: left, y: top, width: Math.max(...own.map((frame) => frame.x + frame.width)) - left, height: Math.max(...own.map((frame) => frame.y + frame.height)) - top };
}

export const easeOut = (t: number) => 1 - (1 - t) ** 3;

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function glideView(from: CanvasView, to: CanvasView, t: number, curve: (t: number) => number = easeOut): CanvasView {
  const k = curve(Math.min(Math.max(t, 0), 1));

  return { scale: from.scale + (to.scale - from.scale) * k, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

type Wheel = { deltaX: number; deltaY: number; ctrlKey: boolean; metaKey: boolean };

export type WheelAction = { kind: 'zoom'; factor: number } | { kind: 'pan'; dx: number; dy: number };

export const wheelDeltaOf = (factor: number): number => -Math.log(factor) / WHEEL_SPEED;

export function wheelOf(e: Wheel): WheelAction {
  if (e.ctrlKey || e.metaKey) {
    return { kind: 'zoom', factor: Math.exp(-e.deltaY * WHEEL_SPEED) };
  }

  return { kind: 'pan', dx: -e.deltaX, dy: -e.deltaY };
}

export const percentOf = (scale: number): string => `${Math.round(scale * 100)}%`;

export enum ZoomControls {
  Shown = 'shown',
  Hidden = 'hidden',
}

export enum CanvasKey {
  In = 'in',
  Out = 'out',
  Fit = 'fit',
  Actual = 'actual',
  Close = 'close'
}

type Press = { key: string; code?: string; shiftKey: boolean; metaKey: boolean; ctrlKey: boolean };

const PLAIN: Record<string, CanvasKey> = {
  Equal: CanvasKey.In,
  NumpadAdd: CanvasKey.In,
  Minus: CanvasKey.Out,
  NumpadSubtract: CanvasKey.Out,
  Digit0: CanvasKey.Fit,
  Numpad0: CanvasKey.Fit,
  Escape: CanvasKey.Close
};

const SHIFTED: Record<string, CanvasKey> = {
  Equal: CanvasKey.In,
  Digit0: CanvasKey.Actual,
  Digit1: CanvasKey.Fit
};

export function canvasKeyOf(e: Press): CanvasKey | null {
  const table = e.shiftKey ? SHIFTED : PLAIN;

  return table[e.code ?? ''] ?? null;
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA']);

export const isTyping = (target: { tagName?: string; isContentEditable?: boolean } | null): boolean => target !== null && (TYPING_TAGS.has(target.tagName ?? '') || target.isContentEditable === true);

export type ViewState = { view: CanvasView; viewport: Viewport };

export const viewChanged = (before: ViewState, after: ViewState): boolean =>
  before.view.x !== after.view.x || before.view.y !== after.view.y || before.view.scale !== after.view.scale || before.viewport.w !== after.viewport.w || before.viewport.h !== after.viewport.h;
