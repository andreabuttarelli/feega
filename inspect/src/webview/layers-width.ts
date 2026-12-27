export const LAYERS_DEFAULT_PX = 232;
export const LAYERS_MIN_PX = 200;
export const LAYERS_MAX_PX = 720;
export const LAYERS_STEP_PX = 16;
const LAYERS_MAX_SHARE = 0.5;
const WIDTH_KEY = 'feega.layers.width';

export const clampLayers = (px: number, areaPx: number): number => Math.max(LAYERS_MIN_PX, Math.min(LAYERS_MAX_PX, areaPx * LAYERS_MAX_SHARE, Math.round(px)));

export const savedLayersWidth = (): number => {
  try {
    const raw = Number(localStorage.getItem(WIDTH_KEY));

    return Number.isFinite(raw) && raw >= LAYERS_MIN_PX ? raw : LAYERS_DEFAULT_PX;
  } catch {
    return LAYERS_DEFAULT_PX;
  }
};

export const saveLayersWidth = (px: number): void => {
  try {
    localStorage.setItem(WIDTH_KEY, String(px));
  } catch {
    return;
  }
};
