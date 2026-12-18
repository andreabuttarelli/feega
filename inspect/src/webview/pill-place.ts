export enum PillSide {
  Below = 'below',
  Above = 'above'
}

export const PILL = { w: 200, h: 28 };

export const PILL_GAP = 8;

type Box = { x: number; y: number; width: number; height: number };

type Canvas = { w: number; h: number };

type Bar = { top: number; height: number };

export function pillPlace(box: Box, canvas: Canvas, bar?: Bar): { left: number; top: number; side: PillSide } {
  const left = Math.max(0, Math.min(canvas.w - PILL.w, box.x + box.width / 2 - PILL.w / 2));
  const below = box.y + box.height + PILL_GAP;
  const barTop = bar?.top ?? box.y;
  const barBottom = bar ? bar.top + bar.height : box.y;
  const above = barTop - PILL_GAP - PILL.h;
  const fitsBelow = below + PILL.h <= canvas.h;
  if (fitsBelow) {
    return { left, top: below, side: PillSide.Below };
  }
  if (above >= 0) {
    return { left, top: above, side: PillSide.Above };
  }
  const clamped = Math.max(0, Math.min(below, canvas.h - PILL.h));

  return { left, top: Math.max(clamped, barBottom), side: PillSide.Below };
}
