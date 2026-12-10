import { excludesInternal, parseInternal } from '$lib/admin/internal-scope';
import type { UsageRow } from '$lib/admin/usage-row';

export type Surrounding = { before: UsageRow[]; at: UsageRow; after: UsageRow[] };

export type UsageRowSource = {
  since: (from: string) => Promise<UsageRow[]>;
  errorsSince: (from: string) => Promise<UsageRow[]>;
  excludedInstalls: () => Promise<string[]>;
  around: (eventId: string) => Promise<Surrounding | null>;
};

type Countable = { install_id: string; ci: boolean | null };

type Exclusion = (row: Countable) => boolean;

const EXCLUSIONS: readonly Exclusion[] = [(row) => row.ci === true];

export async function included<Row extends Countable>(source: Pick<UsageRowSource, 'excludedInstalls'>, rows: Row[], params: URLSearchParams) {
  const internal = excludesInternal(parseInternal(params)) ? new Set(await source.excludedInstalls()) : new Set<string>();

  return rows.filter((row) => !internal.has(row.install_id) && !EXCLUSIONS.some((excluded) => excluded(row)));
}

export const internalState = (params: URLSearchParams) => ({ scope: parseInternal(params), ready: true });
