export type Filter = Record<string, unknown>;

const same = (found: unknown, wanted: unknown): boolean => String(found).toLowerCase() === String(wanted).toLowerCase();

const NAMES = ['name', 'title', 'key', 'id'];

const holds = (found: unknown, wanted: unknown): boolean => {
  if (Array.isArray(found)) {
    return found.some((item) => holds(item, wanted));
  }
  if (found !== null && typeof found === 'object') {
    return NAMES.some((name) => name in found && same((found as Record<string, unknown>)[name], wanted));
  }

  return found !== undefined && found !== null && same(found, wanted);
};

const at = (payload: unknown, path: string): unknown => path.split('.').reduce<unknown>((value, key) => (value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), payload);

export const passes = (payload: unknown, filter: Filter): boolean =>
  Object.entries(filter).every(([path, wanted]) => {
    const found = at(payload, path);

    return (Array.isArray(wanted) ? wanted : [wanted]).some((one) => holds(found, one));
  });
