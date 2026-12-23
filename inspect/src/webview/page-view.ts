import type { CanvasFrame } from './canvas-layout';
import { frameKey } from './flow-boxes';
import { EXTRA_DEVICES, type Devices } from './flow-layout';
import { SIZES, Size } from './sizes';

export const PLAY_KEY = 'KeyP';

export const PAGE_LOADING = 1;

export const LAZY_EXTRA: readonly Size[] = [Size.Tablet, Size.Xl];

const DEFAULT_EXTRA: readonly Size[] = [Size.Phone];

export const EXTRA_LABELS: Readonly<Partial<Record<Size, string>>> = {
  [Size.Tablet]: 'Tablet',
  [Size.Xl]: 'Desktop XL'
};

export type ExtraDevices = Record<string, readonly Size[]>;

export type PlaceholderBox = { size: Size; label: string; x: number; y: number; width: number; height: number };

const enabledOf = (route: string, extraDevices: ExtraDevices): Size[] => {
  const listed = extraDevices[route] ?? [];

  return LAZY_EXTRA.filter((size) => listed.includes(size));
};

const sizesOf = (route: string, extraDevices: ExtraDevices): Size[] => {
  const on = enabledOf(route, extraDevices);

  return [Size.Desktop, ...EXTRA_DEVICES.filter((size) => DEFAULT_EXTRA.includes(size) || on.includes(size))];
};

export const pageKeys = (route: string, extraDevices: ExtraDevices = {}): string[] => sizesOf(route, extraDevices).map((size) => frameKey(route, size));

export const loadKeys = (route: string, extraDevices: ExtraDevices = {}): string[] => [...[Size.Desktop, ...DEFAULT_EXTRA], ...enabledOf(route, extraDevices)].map((size) => frameKey(route, size));

export const pageDevices = (route: string, extraDevices: ExtraDevices = {}): Devices => {
  const on = enabledOf(route, extraDevices);

  return { [route]: EXTRA_DEVICES.filter((size) => DEFAULT_EXTRA.includes(size) || on.includes(size)) };
};

export const focusedKey = (route: string, selected: string | null, extraDevices: ExtraDevices = {}, lead: Size = Size.Desktop): string => (selected !== null && pageKeys(route, extraDevices).includes(selected) ? selected : frameKey(route, lead));

export const liveKeys = (route: string, selected: string | null, extraDevices: ExtraDevices = {}, lead: Size = Size.Desktop): string[] => [focusedKey(route, selected, extraDevices, lead)];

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

const framesOf = (row: Listed, target: string, extraDevices: ExtraDevices): CanvasFrame[] =>
  sizesOf(row.route, extraDevices).map((size) => {
    const width = SIZES[size].width!;
    const height = SIZES[size].height!;

    return { key: frameKey(row.route, size), route: row.route, size, dynamic: row.dynamic, target, x: OFF_CANVAS, y: OFF_CANVAS, width, height, pageHeight: height };
  });

export function prefetchFrames(rows: Listed[], route: string, extraDevices: ExtraDevices = {}): CanvasFrame[] {
  const near = nextPages(rows.map((row) => row.route), route);

  return near.flatMap((one) => {
    const row = rows.find((r) => r.route === one)!;
    const target = targetOf(row);

    return target === null ? [] : framesOf(row, target, extraDevices);
  });
}

export function placeholderBoxes(frames: CanvasFrame[], focus: string | null, enabled: readonly Size[] = []): PlaceholderBox[] {
  if (focus === null) {
    return [];
  }
  const own = frames.filter((f) => f.route === focus && !f.variant);
  if (own.length === 0) {
    return [];
  }
  const missing = LAZY_EXTRA.filter((size) => !enabled.includes(size) && !own.some((f) => f.size === size));
  let left = Math.max(...own.map((f) => f.x + f.width)) + PAGE_GAP;
  const top = Math.min(...own.map((f) => f.y));

  return missing.map((size) => {
    const width = SIZES[size].width!;
    const height = SIZES[size].height!;
    const box: PlaceholderBox = { size, label: EXTRA_LABELS[size] ?? SIZES[size].label, x: left, y: top, width, height };
    left += width + PAGE_GAP;

    return box;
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

const pathOf = (target: string) => target.split(/[?#]/)[0];

export const reportsTarget = (path: string | undefined, target: string | null): boolean => path === undefined || target === null || pathOf(target) === path;

export type Measured = { target: string; height: number };

export function withReport(live: Record<string, Measured>, key: string, height: number, path: string | undefined, target: string | null): Record<string, Measured> {
  if (!reportsTarget(path, target)) {
    return live;
  }
  const route = path ?? target ?? '';
  if (live[key]?.target === route && live[key].height === height) {
    return live;
  }

  return { ...live, [key]: { target: route, height } };
}

export function pageHeights(snaps: Record<string, Measured>, live: Record<string, Measured>, targetOf: (key: string) => string | null): Record<string, number> {
  const heights: Record<string, number> = {};

  for (const source of [snaps, live]) {
    for (const [key, measured] of Object.entries(source)) {
      const target = targetOf(key);
      if (measured.height > 0 && (target === null || pathOf(measured.target) === pathOf(target))) {
        heights[key] = measured.height;
      }
    }
  }

  return heights;
}

export const wokenKey = (woken: string | null, hovered: string | null, moving: boolean, focused: string): string | null => (moving || hovered === null || hovered === focused ? woken : hovered);

export const liveWith = (keys: string[], woken: string | null): string[] => (woken === null || keys.includes(woken) ? keys : [...keys, woken]);
