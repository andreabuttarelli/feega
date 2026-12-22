import type { TokenRow, TokenStore } from './link-token';

export function memoryTokens(): TokenStore & { rows: Map<string, TokenRow> } {
  const rows = new Map<string, TokenRow>();

  return {
    rows,
    put: async (hash, row) => void rows.set(hash, row),
    take: async (hash) => {
      const row = rows.get(hash) ?? null;
      rows.delete(hash);

      return row;
    }
  };
}
