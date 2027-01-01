import { ChatSide } from '../view-places';
import { clampRect, type Rect, type Size } from './window-geometry';

export type Float = Rect & { shrunk: boolean };

export const FLOAT_SIZE: Size = { w: 360, h: 480 };
export const FLOAT_MIN: Size = { w: 280, h: 240 };
export const FLOAT_MARGIN_PX = 16;
export const SHRUNK_PX = 64;

const KEY = 'feega.float.';

export const defaultFloat = (area: Rect, side: ChatSide = ChatSide.Left): Float => {
  const h = Math.min(FLOAT_SIZE.h, area.h - 2 * FLOAT_MARGIN_PX);
  const x = side === ChatSide.Left ? area.x + FLOAT_MARGIN_PX : area.x + area.w - FLOAT_SIZE.w - FLOAT_MARGIN_PX;
  const rect = clampRect({ x, y: area.y + area.h - h - FLOAT_MARGIN_PX, w: FLOAT_SIZE.w, h }, area, FLOAT_MIN);

  return { ...rect, shrunk: false };
};

export const floatRaw = (float: Float): string => JSON.stringify(float);

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export const floatOf = (value: unknown): Float | null => {
  const saved = (value ?? {}) as Partial<Float>;
  const { x, y, w, h, shrunk } = saved;

  return finite(x) && finite(y) && finite(w) && finite(h) && w > 0 && h > 0 ? { x, y, w, h, shrunk: shrunk === true } : null;
};

export const floatFrom = (raw: string | null, area: Rect, side: ChatSide = ChatSide.Left): Float => {
  try {
    const saved = JSON.parse(raw ?? 'null') as Partial<Float> | null;
    const numbers = [saved?.x, saved?.y, saved?.w, saved?.h];
    if (!saved || numbers.some((one) => typeof one !== 'number' || !Number.isFinite(one))) {
      return defaultFloat(area, side);
    }

    return { ...clampRect(saved as Rect, area, FLOAT_MIN), shrunk: saved.shrunk === true };
  } catch {
    return defaultFloat(area, side);
  }
};

export const shownRect = (float: Float): Rect => (float.shrunk ? { x: float.x, y: float.y + float.h - SHRUNK_PX, w: float.w, h: SHRUNK_PX } : { x: float.x, y: float.y, w: float.w, h: float.h });

export const savedFloat = (project: string, area: Rect, side: ChatSide): Float => {
  try {
    return floatFrom(localStorage.getItem(KEY + project), area, side);
  } catch {
    return defaultFloat(area, side);
  }
};

export const saveFloat = (project: string, float: Float) => {
  try {
    localStorage.setItem(KEY + project, floatRaw(float));
  } catch {
    return;
  }
};

const PILL_BAND_PX = 64;
const PILL_EDGE_PX = 8;
const PILL_MIN_PX = 200;

export const pillPlace = (box: Rect, chat: Rect | null, pillPx: number): { x: number; w: number } => {
  const centred = { x: box.w / 2, w: box.w - 2 * PILL_EDGE_PX };
  if (!chat || chat.y + chat.h <= box.y + box.h - PILL_BAND_PX) {
    return centred;
  }
  const from = chat.x - box.x - PILL_EDGE_PX;
  const to = chat.x + chat.w - box.x + PILL_EDGE_PX;
  const half = Math.min(pillPx, centred.w) / 2;
  if (centred.x + half <= from || centred.x - half >= to) {
    return centred;
  }
  const [start, end] = from > box.w - to ? [0, from] : [to, box.w];

  return end - start < PILL_MIN_PX ? centred : { x: (start + end) / 2, w: end - start - 2 * PILL_EDGE_PX };
};
