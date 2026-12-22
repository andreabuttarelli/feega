import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadReadings, recordReading } from './readings';
import { FlowState, SignalKind } from './signal';
import { SourceState, sourcesOf } from './sources';

const rootOf = () => mkdtempSync(join(tmpdir(), 'readings-'));

describe('readings', () => {
  it('a source with no reading says it is not connected', async () => {
    const sources = sourcesOf(await loadReadings(rootOf()));
    const byKind = Object.fromEntries(sources.map((s) => [s.kind, s.state]));

    expect(byKind[SignalKind.BrokenFlow]).toBe(SourceState.NotConnected);
    expect(byKind[SignalKind.AnalyticsCoverage]).toBe(SourceState.NotConnected);
    expect(byKind[SignalKind.NewCommits]).toBe(SourceState.Connected);
    expect(sources.find((s) => s.kind === SignalKind.BrokenFlow)?.hint).toBeTruthy();
  });

  it('a recorded reading connects its source', async () => {
    const root = rootOf();
    await recordReading(root, 'failing', [{ route: '/pricing', count: 2 }], 5);

    const sources = sourcesOf(await loadReadings(root));

    expect(sources.find((s) => s.kind === SignalKind.FailingChecks)).toMatchObject({ state: SourceState.Connected, at: 5 });
  });

  it('a score keeps the previous one as its before', async () => {
    const root = rootOf();
    await recordReading(root, 'scores', [{ route: '/', now: 80, before: null }], 1);
    await recordReading(root, 'scores', [{ route: '/', now: 70, before: null }, { route: '/about', now: 90, before: null }], 2);

    expect((await loadReadings(root)).scores?.value).toEqual([
      { route: '/', now: 70, before: 80 },
      { route: '/about', now: 90, before: null }
    ]);
  });

  it('a flow reading replaces the same flow and keeps the others', async () => {
    const root = rootOf();
    await recordReading(root, 'flows', [{ slug: 'a', route: '/a', state: FlowState.Broken }, { slug: 'b', route: '/b', state: FlowState.Passed }], 1);
    await recordReading(root, 'flows', [{ slug: 'a', route: '/a', state: FlowState.Passed }], 2);

    expect((await loadReadings(root)).flows?.value.map((f) => `${f.slug}:${f.state}`)).toEqual(['a:passed', 'b:passed']);
  });
});
