export type Size = { w: number; h: number };
export type Rect = { x: number; y: number; w: number; h: number };

export enum Side {
  Above = 'above',
  Below = 'below'
}

export const FLOAT_GAP_PX = 10;
export const FLOAT_MARGIN_PX = 8;
export const NAME_ROOM_PX = 26;
export const STRIP_ROOM_PX = 64;

export type FloatIn = { box: Rect; canvas: Size; bar: Size; named: boolean };
export type Floated = { x: number; y: number; side: Side };

export function floatAt({ box, canvas, bar, named }: FloatIn): Floated {
  const above = box.y - FLOAT_GAP_PX - (named ? NAME_ROOM_PX : 0) - bar.h;
  const below = box.y + box.h + FLOAT_GAP_PX;
  const fitsAbove = above >= FLOAT_MARGIN_PX;
  const fitsBelow = below + bar.h <= canvas.h - STRIP_ROOM_PX;
  const side = fitsAbove || !fitsBelow ? Side.Above : Side.Below;
  const wanted = side === Side.Above ? above : below;
  const maxY = Math.max(canvas.h - STRIP_ROOM_PX - bar.h, FLOAT_MARGIN_PX);
  const centred = box.x + box.w / 2 - bar.w / 2;

  return {
    x: Math.round(Math.max(FLOAT_MARGIN_PX, Math.min(centred, canvas.w - bar.w - FLOAT_MARGIN_PX))),
    y: Math.round(Math.max(FLOAT_MARGIN_PX, Math.min(wanted, maxY))),
    side
  };
}
