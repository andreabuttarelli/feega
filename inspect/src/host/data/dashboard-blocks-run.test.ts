import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTROLS, Interval, Range, type ControlState } from './dashboard-controls';
import { ResultKind, runDashboard } from './dashboard-run';
import { Agg, BlockKind, BlockSourceKind, ChartStyle, type Block, type BlockSource, type Dashboard } from './dashboard-spec';
import type { Row } from './data-model';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-20T12:00:00Z');
const source: BlockSource = { kind: BlockSourceKind.File, path: 'events.csv', format: 'csv' as never };
const ago = (n: number) => new Date(NOW - n * DAY).toISOString().slice(0, 10);

const rows: Row[] = [
  { day: ago(1), channel: 'ads', visits: 10, event: 'visit' },
  { day: ago(1), channel: 'seo', visits: 30, event: 'visit' },
  { day: ago(2), channel: 'ads', visits: 20, event: 'signup' },
  { day: ago(2), channel: 'seo', visits: 5, event: 'visit' },
  { day: ago(9), channel: 'ads', visits: 4, event: 'visit' },
  { day: ago(40), channel: 'seo', visits: 8, event: 'paid' }
];

const run = (blocks: Block[], state: Partial<ControlState> = {}, controls: Dashboard['controls'] = null, data: Row[] = rows) => {
  const dashboard: Dashboard = { title: 'T', description: '', controls, blocks };

  return runDashboard('t', dashboard, { read: async () => data, readText: async () => '', now: () => NOW }, { ...DEFAULT_CONTROLS, range: Range.Week, ...state });
};

const metric = (extra: Partial<Extract<Block, { kind: BlockKind.Metric }>> = {}): Block => ({ kind: BlockKind.Metric, source, agg: Agg.Sum, field: 'visits', by: 'day', ...extra });

describe('shared range', () => {
  it('limits a block that has a date column to the range', async () => {
    const result = await run([metric()]);

    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Metric, value: 65 });
  });

  it('follows the range the viewer picked', async () => {
    const result = await run([metric()], { range: Range.Quarter });

    expect(result.blocks[0]).toMatchObject({ value: 77 });
  });

  it('leaves a block without a date column alone', async () => {
    const result = await run([{ kind: BlockKind.Metric, source, agg: Agg.Count }]);

    expect(result.blocks[0]).toMatchObject({ value: 6 });
  });

  it('draws a sparkline of the range, a value per day', async () => {
    const result = await run([metric()]);
    const [block] = result.blocks;

    expect(block.kind === ResultKind.Metric && block.spark).toEqual([0, 0, 0, 0, 25, 40, 0]);
  });
});

describe('compare', () => {
  it('has no change until the viewer asks to compare', async () => {
    expect((await run([metric()])).blocks[0]).toMatchObject({ delta: null });
  });

  it('compares with the same number of days before', async () => {
    const result = await run([metric()], { compare: true });

    expect(result.blocks[0]).toMatchObject({ value: 65, delta: 1525 });
  });

  it('adds a dashed previous series to a time chart', async () => {
    const chart: Block = { kind: BlockKind.Chart, source, chart: ChartStyle.Line, by: 'day', interval: Interval.Day, agg: Agg.Sum, field: 'visits' };
    const [block] = (await run([chart], { compare: true })).blocks;

    expect(block.kind === ResultKind.Chart && block.series.map((s) => [s.name, s.dashed ?? false])).toEqual([['visits', false], ['Previous', true]]);
  });
});

describe('filters', () => {
  it('keeps the rows of the chosen value', async () => {
    const result = await run([metric()], { filters: { channel: 'seo' } });

    expect(result.blocks[0]).toMatchObject({ value: 35 });
  });

  it('lists the values a filter can take', async () => {
    const result = await run([metric()], {}, { ranges: [Range.Week], range: Range.Week, compare: false, filters: ['channel'] });

    expect(result.options).toEqual({ channel: ['ads', 'seo'] });
  });

  it('applies the where of one block on top', async () => {
    const result = await run([metric({ where: { channel: 'ads' } })]);

    expect(result.blocks[0]).toMatchObject({ value: 30 });
  });
});

describe('charts', () => {
  it('makes one series per group value', async () => {
    const chart: Block = { kind: BlockKind.Chart, source, chart: ChartStyle.Stacked, by: 'day', interval: Interval.Day, agg: Agg.Sum, field: 'visits', group: 'channel' };
    const [block] = (await run([chart])).blocks;

    expect(block.kind === ResultKind.Chart && block.series.map((s) => s.name)).toEqual(['seo', 'ads']);
  });

  it('draws several columns as series', async () => {
    const chart: Block = { kind: BlockKind.Chart, source, chart: ChartStyle.Grouped, x: 'day', series: ['visits', 'missing'], interval: Interval.Day, agg: Agg.Count };
    const [block] = (await run([chart])).blocks;

    expect(block).toMatchObject({ labels: expect.any(Array), series: [{ name: 'visits' }, { name: 'missing', values: expect.arrayContaining([0]) }] });
  });
});

describe('funnel', () => {
  it('counts each step and the conversion from the step before', async () => {
    const funnel: Block = { kind: BlockKind.Funnel, source, stage: 'event', steps: ['visit', 'signup', 'paid'], by: 'day' };
    const [block] = (await run([funnel], { range: Range.Month })).blocks;

    expect(block).toMatchObject({ kind: ResultKind.Funnel, steps: [{ label: 'visit', count: 4, step: null, overall: 100 }, { label: 'signup', count: 1, step: 25, overall: 25 }, { label: 'paid', count: 0, step: 0, overall: 0 }] });
  });
});

describe('breakdown, top and donut', () => {
  it('breaks a metric down by a column, biggest first, and can show the change', async () => {
    const breakdown: Block = { kind: BlockKind.Breakdown, source, group: 'channel', metrics: [{ agg: Agg.Sum, field: 'visits', label: 'Visits' }, { agg: Agg.Count }], by: 'day' };
    const [block] = (await run([breakdown], { compare: true })).blocks;

    expect(block).toMatchObject({ kind: ResultKind.Table, columns: ['channel', 'Visits', 'Count', 'Change'], rows: [{ channel: 'seo', Visits: 35, Count: 2, Change: null }, { channel: 'ads', Visits: 30, Count: 2, Change: 650 }] });
  });

  it('sorts a breakdown by a column the author chose', async () => {
    const breakdown: Block = { kind: BlockKind.Breakdown, source, group: 'channel', metrics: [{ agg: Agg.Sum, field: 'visits', label: 'Visits' }], sort: 'channel asc' };
    const [block] = (await run([breakdown])).blocks;

    expect(block.kind === ResultKind.Table && block.rows.map((r) => r.channel)).toEqual(['ads', 'seo']);
  });

  it('lists the top values with their change', async () => {
    const top: Block = { kind: BlockKind.Top, source, group: 'channel', agg: Agg.Sum, field: 'visits', by: 'day', limit: 1 };
    const [block] = (await run([top], { compare: true })).blocks;

    expect(block).toMatchObject({ kind: ResultKind.Top, items: [{ label: 'seo', value: 35, delta: null }] });
  });

  it('slices a donut', async () => {
    const donut: Block = { kind: BlockKind.Donut, source, group: 'channel', agg: Agg.Sum, field: 'visits' };
    const [block] = (await run([donut])).blocks;

    expect(block).toMatchObject({ kind: ResultKind.Donut, slices: [{ label: 'seo', value: 43 }, { label: 'ads', value: 34 }] });
  });
});

describe('cohort', () => {
  it('shows each period as a share of the first one', async () => {
    const cohort: Block = { kind: BlockKind.Cohort, source, cohort: 'week', period: 'n', value: 'active' };
    const data: Row[] = [{ week: 'W1', n: 0, active: 100 }, { week: 'W1', n: 1, active: 40 }, { week: 'W2', n: 0, active: 50 }];
    const [block] = (await run([cohort], {}, null, data)).blocks;

    expect(block).toMatchObject({ kind: ResultKind.Cohort, periods: ['0', '1'], rows: [{ cohort: 'W1', cells: [100, 40] }, { cohort: 'W2', cells: [100, null] }] });
  });
});

describe('layout and failures', () => {
  it('carries the span and the section to the result', async () => {
    const result = await run([{ kind: BlockKind.Markdown, text: 'x', span: 6, section: 'Acquisition' }, metric()]);

    expect(result.blocks[0]).toMatchObject({ span: 6, section: 'Acquisition' });
    expect(result.blocks[1]).toMatchObject({ span: 3 });
  });

  it('reads one source once for the blocks that share it', async () => {
    let reads = 0;
    const dashboard: Dashboard = { title: 'T', description: '', controls: null, blocks: [metric(), metric({ agg: Agg.Count })] };

    await runDashboard('t', dashboard, { read: async () => (reads++, rows), readText: async () => '', now: () => NOW });

    expect(reads).toBe(1);
  });

  it('shows the reason in place of a block that cannot load, and draws the rest', async () => {
    const dashboard: Dashboard = { title: 'T', description: '', controls: null, blocks: [metric(), { kind: BlockKind.Table, source: { kind: BlockSourceKind.Collection, id: 'ghosts' } }] };
    const result = await runDashboard('t', dashboard, { read: async (s) => (s.kind === BlockSourceKind.Collection ? Promise.reject(new Error('No collection named "ghosts"')) : rows), readText: async () => '', now: () => NOW });

    expect(result.blocks.map((b) => b.kind)).toEqual([ResultKind.Metric, ResultKind.Error]);
  });
});
