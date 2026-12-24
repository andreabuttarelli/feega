import { PAGE_WIDTH_PX } from './library';

export type Box = { x: number; y: number; w: number; h: number };

const CARD_RATIO = 10 / 16;
const FULL_WIDTH_SHARE = 0.9;
const ROOM = 0.7;
const MAX_SCALE = 2.5;

export const ratioOf = (width: number): number => width * CARD_RATIO;

export function fitOf(box: Box | null, width: number, height: number): { scale: number; left: number; top: number } {
  const page = width / PAGE_WIDTH_PX;
  if (box === null || box.w >= PAGE_WIDTH_PX * FULL_WIDTH_SHARE) {
    return { scale: page, left: 0, top: 0 };
  }
  const scale = Math.min((width * ROOM) / box.w, (height * ROOM) / box.h, MAX_SCALE);

  return { scale, left: (width - box.w * scale) / 2 - box.x * scale, top: (height - box.h * scale) / 2 - box.y * scale };
}
