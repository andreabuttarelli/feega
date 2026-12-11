import type { PathStep } from './branch-path';
import type { CanvasFrame } from './canvas-layout';
import type { Size } from './sizes';

export type CanvasOpen = { route: string; size: Size; path?: PathStep[] };

export function openOf(frame: CanvasFrame): CanvasOpen | null {
  if (frame.target === null) {
    return null;
  }
  const path = frame.variant?.path;

  return path ? { route: frame.target, size: frame.size, path } : { route: frame.target, size: frame.size };
}

export type Hit = { label: string; title: string; enabled: boolean };
