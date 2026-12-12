const REFERENCE = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/i;
const MAX_HOPS = 16;

export type TokenTable = ReadonlyMap<string, string>;

export function resolveColour(value: string, table: TokenTable): string | null {
  let current = value.trim();

  for (let hop = 0; hop < MAX_HOPS; hop++) {
    const reference = REFERENCE.exec(current);

    if (!reference) {
      return current;
    }

    current = (table.get(reference[1]) ?? reference[2] ?? '').trim();

    if (!current) {
      return null;
    }
  }

  return null;
}
