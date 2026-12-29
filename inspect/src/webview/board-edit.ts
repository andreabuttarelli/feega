import type { Ask } from '../../../packages/boards/src/files';
import { ItemKind, type Box, type Item } from '../../../packages/boards/src/model';
import { mergeItems } from './board-merge';

const sameBox = (a: Box, b: Box): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

const sameFlags = (a: Item, b: Item): boolean => !!a.hidden === !!b.hidden && !!a.locked === !!b.locked;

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
    asks.push({ op: 'add', board, item: { kind: one.kind, content: one.content, id: one.id, x: one.x, y: one.y, w: one.w, h: one.h, author: one.author, ext: one.kind === ItemKind.Image ? extOf(one.source) : undefined, name: one.name, direction: one.direction } });
  }
  const moved = after.filter((one) => had.has(one.id) && !sameBox(had.get(one.id)!, one));
  if (moved.length) {
    asks.push({ op: 'place', board, boxes: moved.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })) });
  }
  for (const one of after.filter((it) => had.has(it.id) && had.get(it.id)!.content !== it.content)) {
    asks.push({ op: 'update', board, id: one.id, patch: { content: one.content } });
  }
  for (const one of after.filter((it) => had.has(it.id) && !sameFlags(had.get(it.id)!, it))) {
    asks.push({ op: 'update', board, id: one.id, patch: { hidden: !!one.hidden, locked: !!one.locked } });
  }
  for (const one of after.filter((it) => had.has(it.id) && had.get(it.id)!.name !== it.name)) {
    asks.push({ op: 'update', board, id: one.id, patch: { name: one.name ?? '' } });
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

type Step = { before: Item[]; after: Item[] };

export type Reverted = { items: Item[]; kept: string[] };

export type Steps = { begin: (items: Item[]) => void; settle: (items: Item[]) => void; undo: (now: Item[]) => Reverted | null; redo: (now: Item[]) => Reverted | null; absorb: (known: Item[], remote: Item[]) => void };

const byId = (items: Item[]): Map<string, Item> => new Map(items.map((one) => [one.id, one]));

const orderOf = (items: Item[], ids: Set<string>): string[] => items.filter((one) => ids.has(one.id)).map((one) => one.id);

const sameStep = (step: Step): boolean => {
  const after = byId(step.after);

  return step.before.length === step.after.length && step.before.every((one, at) => step.after[at].id === one.id && sameItem(one, after.get(one.id)!));
};

const sameItem = (a: Item, b: Item): boolean => sameBox(a, b) && a.content === b.content && a.name === b.name && sameFlags(a, b);

function revert(now: Item[], from: Item[], to: Item[]): Reverted {
  const here = byId(now);
  const was = byId(from);
  const goes = byId(to);
  const kept = new Set<string>();
  let items = now.map((one) => ({ ...one }));
  const at = (id: string) => items.find((one) => one.id === id);

  for (const one of from.filter((it) => !goes.has(it.id))) {
    const current = here.get(one.id);
    if (!current) {
      continue;
    }
    sameItem(current, one) ? (items = items.filter((it) => it.id !== one.id)) : kept.add(one.id);
  }
  for (const one of to.filter((it) => !was.has(it.id))) {
    if (here.has(one.id)) {
      continue;
    }
    const before = to.slice(0, to.indexOf(one)).reverse().find((it) => at(it.id));
    items.splice(before ? items.findIndex((it) => it.id === before.id) + 1 : 0, 0, { ...one });
  }
  for (const target of to.filter((it) => was.has(it.id))) {
    const source = was.get(target.id)!;
    const current = at(target.id);
    if (sameItem(source, target)) {
      continue;
    }
    if (!current) {
      kept.add(target.id);
      continue;
    }
    const clash = (!sameBox(source, target) && !sameBox(current, source) && !sameBox(current, target)) || (source.content !== target.content && current.content !== source.content && current.content !== target.content) || (source.name !== target.name && current.name !== source.name && current.name !== target.name) || (!sameFlags(source, target) && !sameFlags(current, source) && !sameFlags(current, target));
    if (clash) {
      kept.add(target.id);
      continue;
    }
    if (!sameBox(source, target) && sameBox(current, source)) {
      Object.assign(current, { x: target.x, y: target.y, w: target.w, h: target.h });
    }
    if (source.content !== target.content && current.content === source.content) {
      current.content = target.content;
    }
    if (source.name !== target.name && current.name === source.name) {
      current.name = target.name;
    }
    if (!sameFlags(source, target) && sameFlags(current, source)) {
      current.hidden = target.hidden;
      current.locked = target.locked;
    }
  }
  const common = new Set(from.filter((one) => goes.has(one.id)).map((one) => one.id));
  const wantedBefore = orderOf(from, common).join();
  const wantedAfter = orderOf(to, common).join();
  if (wantedBefore !== wantedAfter) {
    if (orderOf(now, common).join() === wantedBefore) {
      const queue = orderOf(to, common).filter((id) => at(id));
      items = items.map((one) => (common.has(one.id) ? at(queue.shift()!)! : one));
    } else {
      [...common].forEach((id) => kept.add(id));
    }
  }

  return { items, kept: [...kept] };
}

export function createSteps(): Steps {
  const past: Step[] = [];
  const future: Step[] = [];
  const copy = (items: Item[]) => items.map((one) => ({ ...one }));
  let open: Item[] | null = null;

  const close = (items: Item[]) => {
    if (!open) {
      return;
    }
    const step = { before: open, after: copy(items) };
    open = null;
    if (sameStep(step)) {
      return;
    }
    past.push(step);
    past.length > HISTORY_LIMIT && past.shift();
  };

  return {
    begin(items) {
      open && close(items);
      open = copy(items);
      future.length = 0;
    },
    settle: close,
    absorb(known, remote) {
      open &&= mergeItems(open, known, remote).value;
    },
    undo(now) {
      close(now);
      const step = past.pop();
      if (!step) {
        return null;
      }
      future.push(step);

      return revert(now, step.after, step.before);
    },
    redo(now) {
      close(now);
      const step = future.pop();
      if (!step) {
        return null;
      }
      past.push(step);

      return revert(now, step.before, step.after);
    }
  };
}

const SLOT_GAP_PX = 40;

const covers = (one: Box, spot: { x: number; y: number }, size: { w: number; h: number }): boolean => one.x < spot.x + size.w && spot.x < one.x + one.w && one.y < spot.y + size.h && spot.y < one.y + one.h;

export function cascade(items: Box[], slot: { x: number; y: number }, size: { w: number; h: number }): { x: number; y: number } {
  let spot = slot;
  for (let hit = items.find((one) => covers(one, spot, size)); hit; hit = items.find((one) => covers(one, spot, size))) {
    spot = { x: hit.x + hit.w + SLOT_GAP_PX, y: spot.y };
  }

  return spot;
}
