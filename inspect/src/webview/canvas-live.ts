import type { CanvasFrame } from './canvas-layout';
import type { CanvasView, Viewport } from './canvas-view';

export const LIVE_CAP = 6;
export const VISIBLE_MARGIN = 200;
export const MIN_LIVE_WIDTH = 240;
export const STICKY_MARGIN = 300;

export const prefetchMargin = (_viewport: Viewport) => VISIBLE_MARGIN;

export type Placed = Pick<CanvasFrame, 'key' | 'target' | 'x' | 'y' | 'width' | 'height'>;

export const touches = (f: Placed, view: CanvasView, viewport: Viewport, margin: number) => {
  const left = f.x * view.scale + view.x;
  const top = f.y * view.scale + view.y;

  return left < viewport.w + margin && left + f.width * view.scale > -margin && top < viewport.h + margin && top + f.height * view.scale > -margin;
};

export const mayBeLive = <T extends { key: string }>(frames: T[], only: string[] | null, pictured: (key: string) => boolean): T[] => frames.filter((f) => only === null || only.includes(f.key) || !pictured(f.key));

export const visibleKeys = (frames: Placed[], view: CanvasView, viewport: Viewport, margin: number): string[] => frames.filter((f) => touches(f, view, viewport, margin)).map((f) => f.key);

export const gapToCentre = (f: Placed, view: CanvasView, viewport: Viewport) => Math.hypot(view.x + (f.x + f.width / 2) * view.scale - viewport.w / 2, view.y + (f.y + f.height / 2) * view.scale - viewport.h / 2);

const STICKY_PULL = 400;
const BEHIND_THE_REST = 1e9;

export function liveSet(frames: Placed[], view: CanvasView, viewport: Viewport, current: string[], minWidth = MIN_LIVE_WIDTH, cap = LIVE_CAP, pinned: string[] = [], tiny: (key: string) => boolean = () => true, silent: (key: string) => boolean = () => false): string[] {
  const held = (f: Placed) => current.includes(f.key);
  const rank = (f: Placed) => gapToCentre(f, view, viewport) - (held(f) ? STICKY_PULL : 0) + (silent(f.key) ? BEHIND_THE_REST : 0);

  const kept = pinned.filter((key) => frames.some((f) => f.key === key && f.target !== null));
  const seen = frames
    .filter((f) => f.target !== null && !pinned.includes(f.key) && (f.width * view.scale >= minWidth || !tiny(f.key)) && touches(f, view, viewport, prefetchMargin(viewport) + (held(f) ? STICKY_MARGIN : 0)))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, Math.max(0, cap - kept.length))
    .map((f) => f.key);

  return [...kept, ...seen];
}
