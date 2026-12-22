import type { Board, Item } from '../../../packages/boards/src/model';

const FIELDS = ['x', 'y', 'w', 'h', 'name', 'hidden', 'locked', 'content'] as const;

type Merged<T> = { value: T; resend: boolean };

const sameField = (a: Item, b: Item, field: (typeof FIELDS)[number]): boolean => (a[field] ?? null) === (b[field] ?? null);

const changed = (local: Item, known: Item): boolean => FIELDS.some((field) => !sameField(local, known, field));

function mergeItem(local: Item, known: Item | undefined, remote: Item): Item {
  if (!known) {
    return { ...remote, ...pickFields(local) };
  }
  const next: Record<string, unknown> = { ...remote };
  for (const field of FIELDS) {
    sameField(local, known, field) || (next[field] = local[field]);
  }
  for (const field of FIELDS) {
    next[field] === undefined && delete next[field];
  }

  return next as Item;
}

const pickFields = (item: Item): Partial<Item> => Object.fromEntries(FIELDS.flatMap((field) => (item[field] === undefined ? [] : [[field, item[field]]])));

const idsIn = (items: Item[], wanted: Set<string>): string => items.filter((one) => wanted.has(one.id)).map((one) => one.id).join();

export function mergeItems(local: Item[], known: Item[], remote: Item[]): Merged<Item[]> {
  const knew = new Map(known.map((one) => [one.id, one]));
  const there = new Map(remote.map((one) => [one.id, one]));
  const mine = new Map(local.map((one) => [one.id, one]));
  let resend = false;

  const kept = local.flatMap((one) => {
    const old = knew.get(one.id);
    const remoteOne = there.get(one.id);
    if (remoteOne) {
      return [mergeItem(one, old, remoteOne)];
    }
    if (!old) {
      return [one];
    }
    if (changed(one, old)) {
      resend = true;

      return [one];
    }

    return [];
  });
  const arrived = remote.filter((one) => !mine.has(one.id) && !knew.has(one.id));
  const common = new Set(local.filter((one) => knew.has(one.id)).map((one) => one.id));
  const reordered = idsIn(local, common) !== idsIn(known, common);
  const byId = new Map(kept.map((one) => [one.id, one]));
  const remoteOrder = remote.flatMap((one) => (byId.has(one.id) ? [byId.get(one.id)!] : []));
  const ownOnly = kept.filter((one) => !there.has(one.id));

  const items = reordered ? [...kept, ...arrived] : [...remoteOrder, ...ownOnly, ...arrived];

  return { value: items, resend };
}

export type Known = Map<string, { title: string; items: Item[] }>;

export function mergeBoards(local: Board[], known: Known, remote: Board[]): { boards: Board[]; resend: boolean } {
  const mine = new Map(local.map((one) => [one.id, one]));
  let resend = false;

  const fromDisk = remote.flatMap((one) => {
    const own = mine.get(one.id);
    const old = known.get(one.id);
    if (!own) {
      return old ? [] : [one];
    }
    if (!old) {
      return [own];
    }
    const merged = mergeItems(own.items, old.items, one.items);
    resend = resend || merged.resend;

    return [{ ...one, title: own.title !== old.title ? own.title : one.title, items: merged.value }];
  });
  const there = new Set(remote.map((one) => one.id));
  const ownOnly = local.filter((one) => !there.has(one.id) && !known.has(one.id));

  return { boards: [...fromDisk, ...ownOnly], resend };
}
