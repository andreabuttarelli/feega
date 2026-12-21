import { describe, expect, it } from 'vitest';
import { Interval, Range } from './dashboard-controls';
import { BlockKind, ChartStyle, parseDashboard } from './dashboard-spec';

const file = { kind: 'file', path: 'data/events.csv', format: 'csv' };
const dash = (...blocks: unknown[]) => JSON.stringify({ title: 'T', blocks });

const parsed = (...blocks: unknown[]) => {
  const result = parseDashboard(dash(...blocks));
  if (!result.ok) {
    throw new Error(result.problem);
  }

  return result.dashboard;
};

const problem = (...blocks: unknown[]) => {
  const result = parseDashboard(dash(...blocks));

  return result.ok ? null : result.problem;
};

describe('layout', () => {
  it('reads a span on a twelve column grid and a section title', () => {
    const [block] = parsed({ kind: 'markdown', text: 'x', span: 6, section: 'Acquisition' }).blocks;

    expect(block).toMatchObject({ span: 6, section: 'Acquisition' });
  });

  it('refuses a span outside the grid', () => {
    expect(problem({ kind: 'markdown', text: 'x', span: 13 })).toMatch(/blocks\[0\].span must be a whole number from 1 to 12/);
  });
});

describe('controls', () => {
  it('has none unless the dashboard asks', () => {
    expect(parsed({ kind: 'markdown', text: 'x' }).controls).toBeNull();
  });

  it('reads ranges, a default range, compare and filters', () => {
    const result = parseDashboard(JSON.stringify({ title: 'T', controls: { ranges: ['7d', '30d', 'custom'], range: '7d', compare: true, filters: ['channel'] }, blocks: [{ kind: 'markdown', text: 'x' }] }));

    expect(result.ok && result.dashboard.controls).toEqual({ ranges: [Range.Week, Range.Month, Range.Custom], range: Range.Week, compare: true, filters: ['channel'] });
  });

  it('offers 7, 30 and 90 days when the controls are empty', () => {
    const result = parseDashboard(JSON.stringify({ title: 'T', controls: {}, blocks: [{ kind: 'markdown', text: 'x' }] }));

    expect(result.ok && result.dashboard.controls).toEqual({ ranges: [Range.Week, Range.Month, Range.Quarter], range: Range.Month, compare: false, filters: [] });
  });

  it('refuses a default range that is not offered', () => {
    const result = parseDashboard(JSON.stringify({ title: 'T', controls: { ranges: ['7d'], range: '90d' }, blocks: [{ kind: 'markdown', text: 'x' }] }));

    expect(result).toEqual({ ok: false, problem: 'controls.range must be one of the ranges offered: 7d' });
  });
});

describe('metric with a sparkline', () => {
  it('takes the where filter', () => {
    expect(parsed({ kind: 'metric', source: file, agg: 'count', by: 'day', where: { channel: 'ads' } }).blocks[0]).toMatchObject({ where: { channel: 'ads' } });
  });

  it('refuses a where that is not text', () => {
    expect(problem({ kind: 'metric', source: file, where: { channel: { x: 1 } } })).toMatch(/blocks\[0\].where/);
  });
});

describe('chart', () => {
  it('draws several columns as series', () => {
    expect(parsed({ kind: 'chart', source: file, x: 'day', series: ['a', 'b'], chart: 'stacked' }).blocks[0]).toMatchObject({ chart: ChartStyle.Stacked, series: ['a', 'b'] });
  });

  it('aggregates over time with an interval, a field and a group', () => {
    expect(parsed({ kind: 'chart', source: file, by: 'day', interval: 'week', agg: 'sum', field: 'visits', group: 'channel', chart: 'area' }).blocks[0]).toMatchObject({ interval: Interval.Week, chart: ChartStyle.Area, group: 'channel' });
  });

  it('defaults to a line by day', () => {
    expect(parsed({ kind: 'chart', source: file, by: 'day' }).blocks[0]).toMatchObject({ chart: ChartStyle.Line, interval: Interval.Day, agg: 'count' });
  });

  it('says what a chart needs', () => {
    expect(problem({ kind: 'chart', source: file })).toMatch(/blocks\[0\] needs x and y, the column names to draw, or by to aggregate over time/);
    expect(problem({ kind: 'chart', source: file, by: 'day', agg: 'sum' })).toMatch(/blocks\[0\].field is required to sum/);
    expect(problem({ kind: 'chart', source: file, by: 'day', chart: 'radar' })).toMatch(/blocks\[0\].chart must be one of/);
  });
});

describe('funnel', () => {
  it('counts the rows at each step of a stage column', () => {
    expect(parsed({ kind: 'funnel', source: file, stage: 'event', steps: ['visit', 'signup', 'paid'] }).blocks[0]).toMatchObject({ kind: BlockKind.Funnel, steps: ['visit', 'signup', 'paid'] });
  });

  it('needs two steps', () => {
    expect(problem({ kind: 'funnel', source: file, stage: 'event', steps: ['visit'] })).toMatch(/blocks\[0\].steps needs at least two/);
    expect(problem({ kind: 'funnel', source: file, steps: ['a', 'b'] })).toMatch(/blocks\[0\].stage/);
  });
});

describe('breakdown, top and donut', () => {
  it('breakdown groups and has several metrics', () => {
    const [block] = parsed({ kind: 'breakdown', source: file, group: 'channel', metrics: [{ agg: 'sum', field: 'visits', label: 'Visits' }, { agg: 'count' }], sort: 'Visits desc' }).blocks;

    expect(block).toMatchObject({ group: 'channel', metrics: [{ agg: 'sum', field: 'visits', label: 'Visits' }, { agg: 'count' }] });
  });

  it('breakdown counts when no metric is given and refuses a metric that needs a field', () => {
    expect(parsed({ kind: 'breakdown', source: file, group: 'channel' }).blocks[0]).toMatchObject({ metrics: [{ agg: 'count' }] });
    expect(problem({ kind: 'breakdown', source: file, group: 'channel', metrics: [{ agg: 'avg' }] })).toMatch(/blocks\[0\].metrics\[0\].field is required to avg/);
  });

  it('top and donut group a column and cut to a limit', () => {
    expect(parsed({ kind: 'top', source: file, group: 'page', limit: 5 }).blocks[0]).toMatchObject({ kind: BlockKind.Top, agg: 'count', limit: 5 });
    expect(parsed({ kind: 'donut', source: file, group: 'device', agg: 'sum', field: 'visits' }).blocks[0]).toMatchObject({ kind: BlockKind.Donut });
    expect(problem({ kind: 'top', source: file })).toMatch(/blocks\[0\].group/);
  });
});

describe('cohort', () => {
  it('reads the three columns of a retention grid', () => {
    expect(parsed({ kind: 'cohort', source: file, cohort: 'week', period: 'n', value: 'active' }).blocks[0]).toMatchObject({ kind: BlockKind.Cohort, cohort: 'week', period: 'n', value: 'active' });
    expect(problem({ kind: 'cohort', source: file, cohort: 'week' })).toMatch(/blocks\[0\].period/);
  });
});

describe('sources', () => {
  it('reads Flows and Checks without options', () => {
    expect(parsed({ kind: 'table', source: { kind: 'flows' } }).blocks[0]).toMatchObject({ source: { kind: 'flows' } });
    expect(parsed({ kind: 'table', source: { kind: 'checks' } }).blocks[0]).toMatchObject({ source: { kind: 'checks' } });
  });

  it('reads an analytics report of a known provider and refuses an unknown one', () => {
    expect(parsed({ kind: 'table', source: { kind: 'analytics', provider: 'posthog', report: 'events', params: { event: 'signup' } } }).blocks[0]).toMatchObject({ source: { kind: 'analytics', provider: 'posthog', report: 'events', params: { event: 'signup' } } });
    expect(problem({ kind: 'table', source: { kind: 'analytics', provider: 'mixpanel', report: 'events' } })).toMatch(/blocks\[0\].source.provider must be one of posthog, plausible, ga4/);
    expect(problem({ kind: 'table', source: { kind: 'analytics', provider: 'posthog' } })).toMatch(/blocks\[0\].source.report/);
  });

  it('names every source kind when the kind is wrong', () => {
    expect(problem({ kind: 'table', source: { kind: 'postgres' } })).toMatch(/collection, file, flows, checks, analytics, composio, http, mcp, fn or markdown/);
  });
});
