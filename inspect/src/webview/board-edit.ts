import type { Ask } from '../../../packages/boards/src/files';
import { ItemKind, type Box, type Item } from '../../../packages/boards/src/model';

const sameBox = (a: Box, b: Box): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

const extOf = (source: string): string => source.split('.').pop() ?? '';

export function diffItems(board: string, before: Item[], after: Item[]): Ask[] {
  const had = new Map(before.map((one) => [one.id, one]));
  const has = new Map(after.map((one) => [one.id, one]));
  const asks: Ask[] = [];
  const gone = before.filter((one) => !has.has(one.id)).map((one) => one.id);
  if (gone.length) {
    asks.push({ op: 'remove', board, ids: gone });
  }
  for (const one of after.filter((it) => !had.has(it.id))) {
    asks.push({ op: 'add', board, item: { kind: one.kind, content: one.content, id: one.id, x: one.x, y: one.y, w: one.w, h: one.h, author: one.author, ext: one.kind === ItemKind.Image ? extOf(one.source) : undefined } });
  }
  const moved = after.filter((one) => had.has(one.id) && !sameBox(had.get(one.id)!, one));
  if (moved.length) {
    asks.push({ op: 'place', board, boxes: moved.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })) });
  }
  for (const one of after.filter((it) => had.has(it.id) && had.get(it.id)!.content !== it.content)) {
    asks.push({ op: 'update', board, id: one.id, patch: { content: one.content } });
  }
  const survivors = before.filter((one) => has.has(one.id)).map((one) => one.id);
  const expected = [...survivors, ...after.filter((one) => !had.has(one.id)).map((one) => one.id)];
  if (expected.join() !== after.map((one) => one.id).join()) {
    asks.push({ op: 'order', board, ids: after.map((one) => one.id) });
  }

  return asks;
}

export function inside(items: Box[] & { id?: string }[], rect: Box): string[] {
  return (items as (Box & { id: string })[]).filter((one) => one.x < rect.x + rect.w && one.x + one.w > rect.x && one.y < rect.y + rect.h && one.y + one.h > rect.y).map((one) => one.id);
}

export const rectOf = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

const HISTORY_LIMIT = 100;

export type Snapshots = { push: (items: Item[]) => void; undo: (now: Item[]) => Item[] | null; redo: (now: Item[]) => Item[] | null };

export function snapshots(): Snapshots {
  const past: Item[][] = [];
  const future: Item[][] = [];
  const copy = (items: Item[]) => items.map((one) => ({ ...one }));

  return {
    push(items) {
      past.push(copy(items));
      past.length > HISTORY_LIMIT && past.shift();
      future.length = 0;
    },
    undo(now) {
      const back = past.pop();
      back && future.push(copy(now));

      return back ?? null;
    },
    redo(now) {
      const forward = future.pop();
      forward && past.push(copy(now));

      return forward ?? null;
    }
  };
}

const CASCADE_PX = 32;

export function cascade(items: Box[], slot: { x: number; y: number }): { x: number; y: number } {
  let spot = slot;
  while (items.some((one) => Math.abs(one.x - spot.x) < CASCADE_PX / 2 && Math.abs(one.y - spot.y) < CASCADE_PX / 2)) {
    spot = { x: spot.x + CASCADE_PX, y: spot.y + CASCADE_PX };
  }

  return spot;
}
