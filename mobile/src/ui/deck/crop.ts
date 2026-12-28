export type Size = { width: number; height: number };

export type Crop = { zoom: number; focusY: number };

export type Placed = { width: number; height: number; left: number; top: number };

export const PHONE_ASPECT = 390 / 844;

export const DEFAULT_CROP: Crop = { zoom: 1, focusY: 0 };

export function cropOf(size: Size, crop: Crop): Placed {
  const width = size.width * crop.zoom;
  const height = width / PHONE_ASPECT;
  const left = -(width - size.width) / 2 || 0;
  const minTop = Math.min(0, size.height - height);
  const rawTop = crop.focusY === 0 ? 0 : size.height / 2 - crop.focusY * height;

  return { width, height, left, top: Math.min(0, Math.max(minTop, rawTop)) };
}
