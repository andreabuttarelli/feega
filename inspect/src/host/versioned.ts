type Deps = { version: () => number; scope: () => string; stamp?: () => Promise<string>; clock?: () => number; maxAgeMs?: number };

type Held<T> = { key: string; at: number; value: Promise<T> };

const DEFAULT_MAX_AGE_MS = 60_000;

export function versioned<T>({ version, scope, stamp = async () => '', clock = Date.now, maxAgeMs = DEFAULT_MAX_AGE_MS }: Deps) {
  let held: Held<T> | null = null;

  return async (compute: () => Promise<T>): Promise<T> => {
    const key = `${scope()}\0${version()}\0${await stamp()}`;
    const now = clock();
    if (held && held.key === key && now - held.at <= maxAgeMs) {
      return held.value;
    }
    const value = compute();
    const mine: Held<T> = { key, at: now, value };
    held = mine;
    value.catch(() => (held === mine ? (held = null) : null));

    return value;
  };
}
