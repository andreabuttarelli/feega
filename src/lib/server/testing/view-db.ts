import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

type Filter = (row: Row) => boolean;

export type ViewDb = SupabaseClient & { read: string[] };

export function viewDb(tables: Record<string, Row[]>, rpc: (name: string, args: Record<string, unknown>) => unknown = () => ({ data: null, error: null })): ViewDb {
  const read: string[] = [];

  const from = (name: string) => {
    read.push(name);
    const filters: Filter[] = [];
    const rows = () => (tables[name] ?? []).filter((row) => filters.every((keep) => keep(row)));
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: (column: string, value: unknown) => (filters.push((row) => row[column] === value), chain),
      in: (column: string, values: unknown[]) => (filters.push((row) => values.includes(row[column])), chain),
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: rows(), error: null })
    };

    return chain;
  };

  return { from, rpc: async (name: string, args: Record<string, unknown>) => rpc(name, args), read } as unknown as ViewDb;
}
