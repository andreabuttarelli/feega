import { buildSources, type SourceRow } from '$lib/admin/sources';
import type { StatsRange } from './stats-range';
import { included, internalState, type UsageRowSource } from './usage-rows';

export type SourceRowSource = Pick<UsageRowSource, 'excludedInstalls'> & { sourcesSince: (from: string) => Promise<SourceRow[]> };

export async function loadSources(source: SourceRowSource, range: StatsRange, params: URLSearchParams) {
  const rows = await included(source, await source.sourcesSince(range.from), params);

  return { sources: buildSources(rows, range), internal: internalState(params) };
}
