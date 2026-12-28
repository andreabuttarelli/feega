import type { Step } from '@feega/live-edit/theme-scales';
import type { Rect } from '../messages';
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

const pxOf = (raw: string | undefined, fallback: number): number => {
  const value = Number.parseFloat(raw ?? '');

  return Number.isFinite(value) ? Math.round(value) : Math.round(fallback);
};

export const startSizeOf = (styles: Record<string, string>, box: Rect): { w: number; h: number } => ({ w: pxOf(styles['width'], box.width), h: pxOf(styles['height'], box.height) });

export const grown = (box: Rect, start: { w: number; h: number }, sizes: Sizes): Rect => ({
  ...box,
  width: box.width + (sizes.width ? sizes.width.px - start.w : 0),
  height: box.height + (sizes.height ? sizes.height.px - start.h : 0)
});
