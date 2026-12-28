import type { Step } from '@feega/live-edit/theme-scales';
import { Snap, snap } from './snap';

export enum SizeGrip {
  Width = 'width',
  Height = 'height',
  Both = 'both'
}

export type Sized = { px: number; step: Step | null };

export type Sizes = { width?: Sized; height?: Sized };

type Grip = { id: SizeGrip; at: [number, number]; cursor: string };

const GRIPS: Grip[] = [
  { id: SizeGrip.Width, at: [100, 50], cursor: 'ew-resize' },
  { id: SizeGrip.Height, at: [50, 100], cursor: 'ns-resize' },
  { id: SizeGrip.Both, at: [100, 100], cursor: 'nwse-resize' }
];

const MIN_SIZE_PX = 1;

const WIDTH_GRIPS = new Set([SizeGrip.Width, SizeGrip.Both]);

const HEIGHT_GRIPS = new Set([SizeGrip.Height, SizeGrip.Both]);

export const sizeGripsOf = (styles: Record<string, string>): Grip[] => (styles['display'] === 'inline' ? [] : GRIPS);

function sized(start: number, travel: number, scale: number, steps: Step[] | null, mode: Snap): Sized {
  const px = Math.max(MIN_SIZE_PX, Math.round(start + travel / scale));

  return steps ? snap(px, steps, mode) : { px, step: null };
}

export function sizedBy(start: { w: number; h: number }, grip: SizeGrip, travel: { dx: number; dy: number }, scale: number, steps: Step[] | null, mode: Snap): Sizes {
  return {
    ...(WIDTH_GRIPS.has(grip) ? { width: sized(start.w, travel.dx, scale, steps, mode) } : {}),
    ...(HEIGHT_GRIPS.has(grip) ? { height: sized(start.h, travel.dy, scale, steps, mode) } : {})
  };
}
