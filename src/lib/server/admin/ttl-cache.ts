type Entry<T> = { value: Promise<T>; expires: number };

const DEFAULT_MAX_ENTRIES = 200;

export function ttlCache<T>(ttlMs: number, clock: () => number = Date.now, maxEntries = DEFAULT_MAX_ENTRIES) {
  const entries = new Map<string, Entry<T>>();

  return (key: string, load: () => Promise<T>): Promise<T> => {
    const known = entries.get(key);
    if (known && known.expires > clock()) {
      return known.value;
    }

    const value = load();
    entries.delete(key);
    entries.set(key, { value, expires: clock() + ttlMs });
    value.catch(() => entries.delete(key));

    while (entries.size > maxEntries) {
      entries.delete(entries.keys().next().value as string);
    }

    return value;
  };
}

type AsyncMethods = Record<string, (...args: never[]) => Promise<unknown>>;

export function memoizeSource<S extends AsyncMethods>(source: S, ttlMs: number, clock: () => number = Date.now): S {
  const cache = ttlCache<unknown>(ttlMs, clock);
  const memo: AsyncMethods = {};

  for (const name of Object.keys(source)) {
    memo[name] = (...args) => cache(`${name}:${JSON.stringify(args)}`, () => source[name](...args));
  }

  return memo as S;
}
