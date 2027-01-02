import type { Item } from '../../../packages/boards/src/model';

export const SHELF_MARK = 'feega-board-items';

export type Shelved = Pick<Item, 'kind' | 'content' | 'author' | 'w' | 'h'> & { id: string; ext: string; dx: number; dy: number; left: number; top: number };

export function shelved(items: Item[]): Shelved[] {
  const left = Math.min(...items.map((one) => one.x));
  const top = Math.min(...items.map((one) => one.y));

  return items.map((one) => ({ id: one.id, kind: one.kind, content: one.content, author: one.author, w: one.w, h: one.h, ext: one.source.split('.').pop() ?? '', dx: one.x - left, dy: one.y - top, left, top }));
}

export const centreOf = (one: Shelved, origin: { x: number; y: number }) => ({ x: origin.x + one.dx + one.w / 2, y: origin.y + one.dy + one.h / 2 });
