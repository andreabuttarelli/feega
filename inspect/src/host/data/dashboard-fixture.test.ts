import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cohortsCsv, eventsCsv, sampleCohorts, sampleEvents } from '../../../test/fixtures/analytics/sample';
import { DEFAULT_CONTROLS } from './dashboard-controls';
import { ResultKind, runDashboard } from './dashboard-run';
import { parseDashboard } from './dashboard-spec';
import type { Row } from './data-model';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const text = readFileSync(new URL('../../../test/fixtures/analytics/dashboard.json', import.meta.url), 'utf8');

const run = async (state = DEFAULT_CONTROLS) => {
  const parsed = parseDashboard(text);
  if (!parsed.ok) {
    throw new Error(parsed.problem);
  }

  return runDashboard('growth', parsed.dashboard, { read: async (source) => ((source as { path?: string }).path?.includes('cohorts') ? (sampleCohorts() as Row[]) : (sampleEvents(NOW) as Row[])), readText: async () => '', now: () => NOW }, state);
};

describe('the sample analytics dashboard', () => {
  it('is a valid spec with the shared controls and the eight analytics blocks', async () => {
    const parsed = parseDashboard(text);

    expect(parsed.ok && parsed.dashboard.controls?.filters).toEqual(['channel', 'device']);
    expect(parsed.ok && new Set(parsed.dashboard.blocks.map((b) => b.kind)).size).toBe(8);
  });

  it('draws every block with no error', async () => {
    const result = await run({ ...DEFAULT_CONTROLS, compare: true });

    expect(result.blocks.filter((b) => b.kind === ResultKind.Error)).toEqual([]);
    expect(result.blocks).toHaveLength(13);
    expect(result.options.channel).toEqual(['direct', 'email', 'search', 'social']);
  });

  it('answers a filter on a channel with fewer visits', async () => {
    const all = await run();
    const search = await run({ ...DEFAULT_CONTROLS, filters: { channel: 'search' } });
    const visits = (r: Awaited<ReturnType<typeof run>>) => (r.blocks[0].kind === ResultKind.Metric ? (r.blocks[0].value ?? 0) : 0);

    expect(visits(search)).toBeGreaterThan(0);
    expect(visits(search)).toBeLessThan(visits(all));
  });

  it('turns the sample data into csv with a header', () => {
    expect(eventsCsv(NOW).split('\n')[0]).toBe('day,channel,device,page,event,value');
    expect(cohortsCsv().split('\n')[0]).toBe('week,n,active');
  });
});
