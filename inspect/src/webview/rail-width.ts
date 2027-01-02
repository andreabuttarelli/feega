export const RAIL_MIN_PX = 240;
export const RAIL_DEFAULT_PX = 288;
export const RAIL_MAX_PX = 480;
export const RAIL_STEP_PX = 16;

const HALF_SHARE = 2;

export const railMax = (viewport: number): number => {
  if (!Number.isFinite(viewport) || viewport <= 0) {
    return RAIL_MAX_PX;
  }

  return Math.max(RAIL_MIN_PX, Math.min(RAIL_MAX_PX, Math.floor(viewport / HALF_SHARE)));
};

export const clampRail = (px: number, viewport = Number.POSITIVE_INFINITY): number => Math.min(railMax(viewport), Math.max(RAIL_MIN_PX, Math.round(px)));

export const railWidthFrom = (raw: unknown): number => {
  const px = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN;
  if (!Number.isFinite(px) || px <= 0) {
    return RAIL_DEFAULT_PX;
  }

  return clampRail(px);
};
