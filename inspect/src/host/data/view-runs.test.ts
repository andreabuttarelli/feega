import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { viewRuns } from './view-runs';
import { dataFacts } from './data-agent-host';
import { Finding, SLOW_MS, dataAgent, type DataAgentPorts } from './data-agent';
import type { Proposal } from '../proposals/proposal';

function project() {
  const root = mkdtempSync(join(tmpdir(), 'view-runs-'));
  mkdirSync(join(root, '.feega/views'), { recursive: true });
  for (const id of ['empty', 'failing', 'slow', 'fine']) {
    writeFileSync(join(root, `.feega/views/${id}.json`), JSON.stringify({ title: id, blocks: [{ kind: 'table', source: { kind: 'collection', id: 'posts' } }] }));
  }

  return root;
}

const ran = (rows: number | null, ms: number, error?: string) => ({ ran: { rows, ms, ...(error && { error }) } });

describe('the last run of every view, kept for the data agent', () => {
  it('sums rows, takes the slowest block and the first error', async () => {
    const root = project();

    await viewRuns(root).record('mix', [ran(2, 30), ran(3, 900, 'list timed out'), ran(null, 1)]);

    expect((await viewRuns(root).read()).mix).toEqual({ rows: 5, ms: 900, error: 'list timed out' });
  });

  it('keeps no rows for a view that reads nothing', async () => {
    const root = project();

    await viewRuns(root).record('notes', [ran(null, 1)]);

    expect((await viewRuns(root).read()).notes.rows).toBeNull();
  });

  it('feeds the detectors: an empty, a failing and a slow view get their proposals', async () => {
    const root = project();
    const runs = viewRuns(root);
    await runs.record('empty', [ran(0, 20)]);
    await runs.record('failing', [ran(null, 20, 'connection refused')]);
    await runs.record('slow', [ran(40, SLOW_MS + 1)]);
    await runs.record('fine', [ran(40, 20)]);
    const saved: Proposal[] = [];
    const ports: DataAgentPorts = { project: 'site', ...dataFacts(root), existing: async () => [], save: async (p) => void saved.push(p), now: () => '2026-12-20T00:00:00Z', newId: () => String(saved.length) };

    await dataAgent(ports);

    expect(saved.map((p) => p.signal.fingerprint).sort()).toEqual([`${Finding.Empty}:empty`, `${Finding.Failing}:failing`, `${Finding.Slow}:slow`]);
  });
});
