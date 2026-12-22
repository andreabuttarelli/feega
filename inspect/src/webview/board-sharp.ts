export const MAX_SHOT_SCALE = 4;
export const MAX_SHOT_PIXELS = 16_000_000;

export type Shot = { scale: number; width: number; height: number };

type Want = { zoom: number; density: number; width: number; height: number };

export function sharpScaleOf({ zoom, density, width, height }: Want): number {
  const wanted = Math.min(MAX_SHOT_SCALE, Math.max(1, Math.ceil(zoom * density)));
  const room = Math.floor(Math.sqrt(MAX_SHOT_PIXELS / Math.max(1, width * height)));

  return Math.max(1, Math.min(wanted, room));
}

export const needsRetake = (taken: Shot, now: Shot): boolean => taken.width !== now.width || taken.height !== now.height || now.scale > taken.scale;
