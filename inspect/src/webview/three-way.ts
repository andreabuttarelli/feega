const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function mergeRecord<T>(local: Record<string, T>, seen: Record<string, T>, incoming: Record<string, T>): Record<string, T> {
  const keys = [...new Set([...Object.keys(incoming), ...Object.keys(local), ...Object.keys(seen)])];
  const merged: Record<string, T> = {};
  for (const key of keys) {
    const value = same(local[key], seen[key]) ? incoming[key] : local[key];
    value !== undefined && (merged[key] = value);
  }

  return merged;
}

export function mergeList<T>(local: T[], seen: T[], incoming: T[], keyOf: (one: T) => string): T[] {
  const merged = mergeRecord(Object.fromEntries(local.map((one) => [keyOf(one), one])), Object.fromEntries(seen.map((one) => [keyOf(one), one])), Object.fromEntries(incoming.map((one) => [keyOf(one), one])));
  const order = [...incoming.map(keyOf), ...local.map(keyOf)];

  return [...new Set(order)].flatMap((key) => (key in merged ? [merged[key]] : []));
}
