type Json = unknown;

export type JsonMerge = { merged: true; value: Json } | { merged: false };

const GAVE_UP: JsonMerge = { merged: false };

const isObject = (value: Json): value is Record<string, Json> => typeof value === 'object' && value !== null && !Array.isArray(value);

const canon = (value: Json): string => JSON.stringify(value, (_key, item) => (isObject(item) ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]])) : item));

const same = (a: Json, b: Json): boolean => canon(a) === canon(b);

type Element = Record<string, Json> & { id: string };

const isElement = (value: Json): value is Element => isObject(value) && typeof value.id === 'string';

const elementsOf = (value: Json): Element[] | null => {
  if (value === undefined) {
    return [];
  }

  return Array.isArray(value) && value.every(isElement) ? value : null;
};

function mergeObjects(base: Json, here: Record<string, Json>, there: Record<string, Json>): JsonMerge {
  const before = isObject(base) ? base : {};
  const value: Record<string, Json> = {};

  for (const key of new Set([...Object.keys(here), ...Object.keys(there)])) {
    const result = mergeJson(before[key], here[key], there[key]);
    if (!result.merged) {
      return GAVE_UP;
    }
    if (result.value !== undefined) {
      value[key] = result.value;
    }
  }

  return { merged: true, value };
}

function mergeElements(base: Json, here: Json, there: Json): JsonMerge {
  const lists = [elementsOf(base), elementsOf(here), elementsOf(there)];
  if (lists.some((list) => list === null)) {
    return GAVE_UP;
  }

  const [before, mine, theirs] = lists as Element[][];
  const byId = (list: Element[]) => new Map(list.map((element) => [element.id, element]));
  const [was, ours, other] = [byId(before), byId(mine), byId(theirs)];
  const value: Json[] = [];

  for (const id of new Set([...ours.keys(), ...other.keys()])) {
    const result = mergeJson(was.get(id), ours.get(id), other.get(id));
    if (!result.merged) {
      return GAVE_UP;
    }
    if (result.value !== undefined) {
      value.push(result.value);
    }
  }

  return { merged: true, value };
}

export function mergeJson(base: Json, here: Json, there: Json): JsonMerge {
  if (same(here, there) || same(base, there)) {
    return { merged: true, value: here };
  }
  if (same(base, here)) {
    return { merged: true, value: there };
  }
  if (isObject(here) && isObject(there)) {
    return mergeObjects(base, here, there);
  }
  if (Array.isArray(here) && Array.isArray(there)) {
    return mergeElements(base, here, there);
  }

  return GAVE_UP;
}
