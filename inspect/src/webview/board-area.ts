import type { Area } from '../../../packages/boards/src/component';
import { Grip, MIN_SIZE, dragged, type Box, type Resize } from './board-drag';

export type Extent = { width: number; height: number };

export type Fill = { w: boolean; h: boolean };

export type Sides = { w: boolean; h: boolean };

export const PROBE_SMALL: Extent = { width: 480, height: 320 };
export const PROBE_LARGE: Extent = { width: 960, height: 640 };
export const PAGE_AREA = { w: 1280, h: 800 };
export const BLOCK_WIDTH_PX = 480;

const FOLLOW_SHARE = 0.5;
const EMPTY_PX = 8;

const follows = (small: number, large: number, probeSmall: number, probeLarge: number): boolean => large - small >= FOLLOW_SHARE * (probeLarge - probeSmall);

export const fillOf = (small: Extent, large: Extent): Fill => ({
  w: follows(small.width, large.width, PROBE_SMALL.width, PROBE_LARGE.width),
  h: follows(small.height, large.height, PROBE_SMALL.height, PROBE_LARGE.height)
});

export function firstArea(natural: Extent, fill: Fill): Area {
  const w = fill.w || natural.width < EMPTY_PX;
  const h = fill.h || natural.height < EMPTY_PX;

  if (w && h) {
    return { w: PAGE_AREA.w, h: PAGE_AREA.h };
  }

  return w ? { w: BLOCK_WIDTH_PX } : h ? { h: PAGE_AREA.h } : {};
}

const kept = (persisted: number | undefined, measured: number | undefined, released: boolean | undefined): number | undefined => persisted ?? (released ? undefined : measured);

export function effectiveOf(persisted: Area | undefined, measured: Area | undefined, released?: Sides): Area {
  const w = kept(persisted?.w, measured?.w, released?.w);
  const h = kept(persisted?.h, measured?.h, released?.h);

  return { ...(w && { w }), ...(h && { h }) };
}

export const sidesOfArea = (area: Area): Sides => ({ w: Boolean(area.w), h: Boolean(area.h) });

export const sizeAfterReport = (area: Area, reported: Extent): { w: number; h: number } => ({ w: area.w ?? reported.width, h: area.h ?? reported.height });

const WIDTH_GRIPS =new Set<Resize>([Grip.E, Grip.W, Grip.NE, Grip.SE, Grip.SW, Grip.NW]);
const HEIGHT_GRIPS = new Set<Resize>([Grip.N, Grip.S, Grip.NE, Grip.SE, Grip.SW, Grip.NW]);
const LEFT_GRIPS = new Set<Resize>([Grip.W, Grip.NW, Grip.SW]);
const TOP_GRIPS = new Set<Resize>([Grip.N, Grip.NE, Grip.NW]);
const WIDTH_ONLY = new Set<Resize>([Grip.E, Grip.W]);
const HEIGHT_ONLY = new Set<Resize>([Grip.N, Grip.S]);

export const sidesOf = (grip: Resize): Sides => ({ w: WIDTH_GRIPS.has(grip), h: HEIGHT_GRIPS.has(grip) });

function drivingFactor(box: Box, next: Box, grip: Resize): number {
  const wide = next.w / box.w;
  const tall = next.h / box.h;
  if (WIDTH_ONLY.has(grip)) {
    return wide;
  }
  if (HEIGHT_ONLY.has(grip)) {
    return tall;
  }

  return Math.abs(wide - 1) >= Math.abs(tall - 1) ? wide : tall;
}

export function resizedBox(box: Box, grip: Resize, dx: number, dy: number, keepRatio: boolean): Box {
  const next = dragged(box, grip, dx, dy);
  if (!keepRatio || box.w <= 0 || box.h <= 0) {
    return next;
  }
  const factor = Math.max(drivingFactor(box, next, grip), MIN_SIZE / Math.min(box.w, box.h));
  const w = Math.round(box.w * factor);
  const h = Math.round(box.h * factor);

  return { x: LEFT_GRIPS.has(grip) ? box.x + box.w - w : box.x, y: TOP_GRIPS.has(grip) ? box.y + box.h - h : box.y, w, h };
}
