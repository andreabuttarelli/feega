import type { PGlite } from '@electric-sql/pglite';

export const SUPABASE_STUBS: string;
export const PGLITE_HAS_NO_PGVECTOR: [RegExp, string][];
export function loadSchema(db: PGlite): Promise<void>;
