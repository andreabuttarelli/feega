import type { CanvasFrame } from './canvas-layout';
import { frameKey } from './flow-boxes';
import { EXTRA_DEVICES, type Devices } from './flow-layout';
import { SIZES, Size } from './sizes';

export const PLAY_KEY = 'KeyP';

export const PAGE_LOADING = 1;

export const pageKeys = (route: string): string[] => [Size.Desktop, ...EXTRA_DEVICES].map((size) => frameKey(route, size));

export const loadKeys = (route: string): string[] => [...pageKeys(route).filter((key) => key !== frameKey(route, Size.Xl)), frameKey(route, Size.Xl)];

export const pageDevices = (route: string): Devices => ({ [route]: EXTRA_DEVICES });

export const focusedKey = (route: string, selected: string | null): string => (selected !== null && pageKeys(route).includes(selected) ? selected : frameKey(route, Size.Desktop));

export const liveKeys = (route: string, selected: string | null): string[] => [...new Set([focusedKey(route, selected), ...loadKeys(route)])];

export function nextPages(routes: string[], route: string): string[] {
  const at = routes.indexOf(route);
  if (at < 0) {
    return [];
  }

  return [routes[at + 1], routes[at - 1]].filter((one) => one !== undefined);
}

const OFF_CANVAS = -1e6;

type Listed = { route: string; dynamic: boolean; examples: { path: string }[] };

const targetOf = (row: Listed): string | null => (row.dynamic ? (row.examples[0]?.path ?? null) : row.route);

const framesOf = (row: Listed, target: string): CanvasFrame[] =>
  [Size.Desktop, ...EXTRA_DEVICES].map((size) => {
    const width = SIZES[size].width!;
    const height = SIZES[size].height!;

    return { key: frameKey(row.route, size), route: row.route, size, dynamic: row.dynamic, target, x: OFF_CANVAS, y: OFF_CANVAS, width, height, pageHeight: height };
  });

export function prefetchFrames(rows: Listed[], route: string): CanvasFrame[] {
  const near = nextPages(rows.map((row) => row.route), route);

  return near.flatMap((one) => {
    const row = rows.find((r) => r.route === one)!;
    const target = targetOf(row);

    return target === null ? [] : framesOf(row, target);
  });
}

export const PAGE_GAP = 80;

type Boxed = { x: number; width: number };

export function snugColumns<T extends Boxed>(frames: T[], gap: number = PAGE_GAP): T[] {
  const byX = [...frames].sort((a, b) => a.x - b.x);
  const placed = new Map<T, number>();
  let left = byX[0]?.x ?? 0;

  for (const frame of byX) {
    placed.set(frame, left);
    left += frame.width + gap;
  }

  return frames.map((frame) => ({ ...frame, x: placed.get(frame)! }));
}

export function snugPage<T extends Boxed, B extends { x: number; width: number }>(placed: { frames: T[]; bounds: B }): { frames: T[]; bounds: B } {
  const frames = snugColumns(placed.frames);
  const right = Math.max(placed.bounds.x, ...frames.map((frame) => frame.x + frame.width));

  return { frames, bounds: { ...placed.bounds, width: right - placed.bounds.x } };
}

export type Measured = { target: string; height: number };

export function pageHeights(snaps: Record<string, Measured>, live: Record<string, Measured>, targetOf: (key: string) => string | null): Record<string, number> {
  const heights: Record<string, number> = {};

  for (const source of [snaps, live]) {
    for (const [key, measured] of Object.entries(source)) {
      const target = targetOf(key);
      if (measured.height > 0 && (target === null || measured.target === target)) {
        heights[key] = measured.height;
      }
    }
  }

  return heights;
}
