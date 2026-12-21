import { describe, expect, it } from 'vitest';
import type { Row } from './data-model';
import { Agg, BlockKind, BlockSourceKind, ChartStyle, type Block, type BlockSource, type Dashboard } from './dashboard-spec';
import { ResultKind, runDashboard } from './dashboard-run';
import { Interval } from './dashboard-controls';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-20T12:00:00Z');
const source: BlockSource = { kind: BlockSourceKind.Collection, id: 'posts' };

const day = (ago: number) => new Date(NOW - ago * DAY).toISOString();

const rows: Row[] = [
  { title: 'A', views: 10, date: day(1) },
  { title: 'B', views: 30, date: day(2) },
  { title: 'C', views: 20, date: day(10) },
  { title: 'D', views: 5, date: day(11) }
];

const run = (blocks: Block[], read: (s: BlockSource) => Promise<Row[]> = async () => rows, texts: Record<string, string> = {}) => {
  const dashboard: Dashboard = { title: 'T', description: '', controls: null, blocks };

  return runDashboard('t', dashboard, { read, readText: async (path) => texts[path] ?? Promise.reject(new Error(`No file ${path}`)), now: () => NOW });
};

describe('runDashboard', () => {
  it('counts rows for a metric', async () => {
    const result = await run([{ kind: BlockKind.Metric, source, agg: Agg.Count }]);

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Metric, value: 4, delta: null });
  });

  it.each([
    [Agg.Sum, 65],
    [Agg.Avg, 16.25],
    [Agg.Min, 5],
    [Agg.Max, 30]
  ])('computes %s of a field', async (agg, value) => {
    const result = await run([{ kind: BlockKind.Metric, source, agg, field: 'views' }]);

    expect(result.blocks[0]).toMatchObject({ value });
  });

  it('compares the last days with the days before as a percentage', async () => {
    const result = await run([{ kind: BlockKind.Metric, source, agg: Agg.Sum, field: 'views', by: 'date', days: 7 }]);

    expect(result.blocks[0]).toMatchObject({ value: 40, delta: 60 });
  });

  it('has no delta when the days before are empty', async () => {
    const result = await run([{ kind: BlockKind.Metric, source, agg: Agg.Count, by: 'date', days: 3 }]);

    expect(result.blocks[0]).toMatchObject({ value: 2, delta: null });
  });

  it('draws a chart from two columns', async () => {
    const result = await run([{ kind: BlockKind.Chart, source, x: 'title', y: 'views', chart: ChartStyle.Bar, interval: Interval.Day, agg: Agg.Count }]);

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Chart, chart: 'bar', labels: ['A', 'B', 'C', 'D'], series: [{ name: 'views', values: [10, 30, 20, 5] }] });
  });

  it('skips chart rows whose y is not a number', async () => {
    const result = await run([{ kind: BlockKind.Chart, source, x: 'title', y: 'views', chart: ChartStyle.Line, interval: Interval.Day, agg: Agg.Count }], async () => [{ title: 'A', views: 'many' }, { title: 'B', views: 2 }]);

    expect(result.blocks[0]).toMatchObject({ labels: ['B'], series: [{ name: 'views', values: [2] }] });
  });

  it('sorts and limits a table and keeps the asked columns', async () => {
    const result = await run([{ kind: BlockKind.Table, source, columns: ['title', 'views'], sort: 'views desc', limit: 2 }]);

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Table, columns: ['title', 'views'], rows: [{ title: 'B', views: 30 }, { title: 'C', views: 20 }] });
  });

  it('shows every column of the first row when none are asked', async () => {
    const result = await run([{ kind: BlockKind.Table, source }]);

    expect(result.blocks[0]).toMatchObject({ columns: ['title', 'views', 'date'] });
  });

  it('lists a label and a subtitle per row', async () => {
    const result = await run([{ kind: BlockKind.List, source, label: 'title', subtitle: 'views', limit: 2 }]);

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.List, items: [{ label: 'A', subtitle: '10' }, { label: 'B', subtitle: '30' }] });
  });

  it('passes inline markdown through and reads markdown from a file', async () => {
    const result = await run([{ kind: BlockKind.Markdown, text: '# Hi' }, { kind: BlockKind.Markdown, path: 'docs/n.md' }], undefined, { 'docs/n.md': 'From a file' });

    expect(result.blocks.map((b) => (b as { text: string }).text)).toEqual(['# Hi', 'From a file']);
  });

  it('turns a failing block into an error block and keeps the rest', async () => {
    const result = await run([{ kind: BlockKind.Table, source }, { kind: BlockKind.Markdown, path: 'missing.md' }, { kind: BlockKind.Markdown, text: 'ok' }]);

    expect(result.blocks.map((b) => b.kind)).toEqual([ResultKind.Table, ResultKind.Error, ResultKind.Markdown]);
    expect(result.blocks[1]).toMatchObject({ problem: 'No file missing.md' });
  });

  it('carries the id, title and time', async () => {
    const result = await run([{ kind: BlockKind.Markdown, text: 'x' }]);

    expect(result).toMatchObject({ id: 't', title: 'T', at: NOW });
  });
});

describe('what each block reports about its run', () => {
  it('records rows read and time taken', async () => {
    let tick = 0;
    const dashboard: Dashboard = { title: 'T', description: '', controls: null, blocks: [{ kind: BlockKind.Metric, source, agg: Agg.Count }] };

    const result = await runDashboard('t', dashboard, { read: async () => rows, readText: async () => '', now: () => (tick += 7) });

    expect(result.blocks[0].ran).toEqual({ rows: 4, ms: 7 });
  });

  it('records the error of a block that fails', async () => {
    const result = await run([{ kind: BlockKind.Metric, source, agg: Agg.Count }], async () => Promise.reject(new Error('list timed out')));

    expect(result.blocks[0].ran).toMatchObject({ rows: null, error: 'list timed out' });
  });

  it('records no rows for a block that reads nothing', async () => {
    const result = await run([{ kind: BlockKind.Markdown, text: 'Hello' }]);

    expect(result.blocks[0].ran.rows).toBeNull();
  });
});
