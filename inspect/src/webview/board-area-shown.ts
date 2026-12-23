import type { Box } from '../../../packages/boards/src/model';

export type Shown = { board: string; box: Box } | null;

const SIDES = /^(\d+)x(\d+)$/;

export function areaOf(text: string | undefined): Box | null {
  const sides = SIDES.exec(text ?? '');

  return sides ? { x: 0, y: 0, w: Number(sides[1]), h: Number(sides[2]) } : null;
}

type Pointed = { id?: string; item?: string; area?: string };

export function shownAfter(now: Shown, { id, item, area }: Pointed): Shown {
  const box = areaOf(area);
  if (id && box) {
    return { board: id, box };
  }

  return item && now?.board === id ? now : null;
}

export const isShown = (shown: Shown, board: string, item: Box | undefined): boolean =>
  shown?.board === board && item !== undefined && item.x >= shown.box.x && item.y >= shown.box.y && item.x + item.w <= shown.box.x + shown.box.w && item.y + item.h <= shown.box.y + shown.box.h;
