import { frameKey } from './flow-boxes';
import type { Devices } from './flow-layout';
import { Size } from './sizes';

const EXTRA_DEVICES = [Size.Tablet, Size.Phone];

export const PLAY_KEY = 'KeyP';

export const pageKeys = (route: string): string[] => [Size.Desktop, ...EXTRA_DEVICES].map((size) => frameKey(route, size));

export const pageDevices = (route: string): Devices => ({ [route]: EXTRA_DEVICES });

export const focusedKey = (route: string, selected: string | null): string => (selected !== null && pageKeys(route).includes(selected) ? selected : frameKey(route, Size.Desktop));

export const liveKeys = (route: string, selected: string | null, hovered: string | null): string[] => [...new Set([focusedKey(route, selected), ...(hovered !== null && pageKeys(route).includes(hovered) ? [hovered] : [])])];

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
