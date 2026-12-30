import type { SupabaseClient } from '@supabase/supabase-js';
import { NotReady } from './ledger-db';

export type SpareRow = { name: string; template: string; region: string; createdAtMs: number };

export type NewSpare = { name: string; template: string; region: string; createdAtMs?: number };

export interface Spares {
  list(): Promise<SpareRow[]>;
  add(row: NewSpare): Promise<void>;
  claim(template: string, region: string): Promise<SpareRow | null>;
  drop(name: string): Promise<boolean>;
}

type Raw = Record<string, unknown>;
type Failure = { code?: string; message: string };

const MISSING_TABLE_CODES: readonly string[] = ['42P01', 'PGRST205'];
const TABLE = 'cloud_spare_machines';

const isMissingTable = (error: Failure | null): boolean => Boolean(error?.code && MISSING_TABLE_CODES.includes(error.code));

const rowOf = (raw: Raw): SpareRow => ({
  name: raw.name as string,
  template: raw.template as string,
  region: raw.region as string,
  createdAtMs: typeof raw.created_at === 'string' ? Date.parse(raw.created_at) : 0
});

export function sparesDb(db: SupabaseClient): Spares {
  const table = () => db.from(TABLE);

  const list = async (): Promise<SpareRow[]> => {
    const { data, error } = await table().select('*').order('created_at', { ascending: true });
    if (isMissingTable(error)) {
      throw new NotReady();
    }
    if (error) {
      throw new Error(`cloud spare machines: ${error.message}`);
    }

    return ((data ?? []) as Raw[]).map(rowOf);
  };

  const drop = async (name: string): Promise<boolean> => {
    const { data, error } = await table().delete().eq('name', name).select('name').maybeSingle();
    if (isMissingTable(error)) {
      return false;
    }
    if (error) {
      throw new Error(`cloud spare machines: ${error.message}`);
    }

    return Boolean(data);
  };

  return {
    list,

    async add(row) {
      const { error } = await table().insert({
        name: row.name,
        template: row.template,
        region: row.region,
        ...(row.createdAtMs !== undefined && { created_at: new Date(row.createdAtMs).toISOString() })
      });
      if (error) {
        throw new Error(`cloud spare machines: ${error.message}`);
      }
    },

    async claim(template, region) {
      const candidates = (await list()).filter((row) => row.template === template && row.region === region);

      for (const candidate of candidates) {
        const { data, error } = await table()
          .delete()
          .eq('name', candidate.name)
          .eq('template', template)
          .eq('region', region)
          .select('*')
          .maybeSingle();
        if (isMissingTable(error)) {
          return null;
        }
        if (error) {
          throw new Error(`cloud spare machines: ${error.message}`);
        }
        if (data) {
          return rowOf(data as Raw);
        }
      }

      return null;
    },

    drop
  };
}
