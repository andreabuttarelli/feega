import { describe, expect, it } from 'vitest';
import { BlockKind, parseDashboard } from './dashboard-spec';

const posts = { kind: 'collection', id: 'posts' };

const ok = (raw: unknown) => {
  const parsed = parseDashboard(JSON.stringify(raw));
  if (!parsed.ok) {
    throw new Error(parsed.problem);
  }

  return parsed.dashboard;
};

const problem = (raw: unknown) => {
  const parsed = parseDashboard(typeof raw === 'string' ? raw : JSON.stringify(raw));

  return parsed.ok ? null : parsed.problem;
};

describe('parseDashboard', () => {
  it('reads a title and one block of each kind', () => {
    const dashboard = ok({
      title: 'Launch',
      blocks: [
        { kind: 'metric', title: 'Posts', source: posts, agg: 'count' },
        { kind: 'chart', source: { kind: 'file', path: 'data/visits.csv', format: 'csv' }, x: 'day', y: 'visits', chart: 'bar' },
        { kind: 'table', source: posts, columns: ['title', 'date'], sort: 'date desc', limit: 5 },
        { kind: 'list', source: posts, label: 'title', subtitle: 'date' },
        { kind: 'markdown', text: '# Notes' }
      ]
    });

    expect(dashboard.title).toBe('Launch');
    expect(dashboard.blocks.map((b) => b.kind)).toEqual([BlockKind.Metric, BlockKind.Chart, BlockKind.Table, BlockKind.List, BlockKind.Markdown]);
  });

  it('rejects text that is not JSON', () => {
    expect(problem('{ nope')).toMatch(/not valid JSON/);
  });

  it('names a missing title', () => {
    expect(problem({ blocks: [{ kind: 'markdown', text: 'x' }] })).toMatch(/title/);
  });

  it('requires at least one block', () => {
    expect(problem({ title: 'x', blocks: [] })).toMatch(/at least one block/);
  });

  it('rejects an unknown block kind and lists the valid ones', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'script', code: 'alert(1)' }] })).toMatch(/blocks\[0\].kind must be one of metric, chart, funnel, breakdown, cohort, top, donut, table, list, markdown/);
  });

  it('points at the block that is wrong', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'markdown', text: 'ok' }, { kind: 'chart', source: posts, x: 'day' }] })).toMatch(/blocks\[1\].*y/);
  });

  it('rejects a block without a source where one is needed', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'table' }] })).toMatch(/blocks\[0\].source/);
  });

  it('rejects an unknown source kind', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'table', source: { kind: 'postgres' } }] })).toMatch(/collection, file, flows, checks, analytics, composio, http, mcp, fn or markdown/);
  });

  it('rejects a file path that leaves the repository', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'table', source: { kind: 'file', path: '../secrets.json', format: 'json' } }] })).toMatch(/inside the repository/);
    expect(problem({ title: 'x', blocks: [{ kind: 'table', source: { kind: 'file', path: '/etc/passwd', format: 'json' } }] })).toMatch(/inside the repository/);
  });

  it('rejects a file format that is not json or csv', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'table', source: { kind: 'file', path: 'a.ts', format: 'ts' } }] })).toMatch(/json or csv/);
  });

  it('requires a field for every metric aggregation but count', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'metric', source: posts, agg: 'sum' }] })).toMatch(/field/);
    expect(ok({ title: 'x', blocks: [{ kind: 'metric', source: posts, agg: 'sum', field: 'views' }] }).blocks).toHaveLength(1);
  });

  it('asks for the date column when a metric has a delta window', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'metric', source: posts, agg: 'count', days: 7 }] })).toMatch(/by/);
  });

  it('rejects a sort that is not a column name with an optional direction', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'table', source: posts, sort: 'date; drop table' }] })).toMatch(/sort/);
  });

  it('reads a markdown block from a file of the repository', () => {
    const dashboard = ok({ title: 'x', blocks: [{ kind: 'markdown', path: 'docs/notes.md' }] });

    expect(dashboard.blocks[0]).toMatchObject({ kind: 'markdown', path: 'docs/notes.md' });
  });

  it('requires markdown to carry text or a path', () => {
    expect(problem({ title: 'x', blocks: [{ kind: 'markdown' }] })).toMatch(/text or path/);
  });
});

describe('a page view', () => {
  const page = { kind: 'page', title: 'Q4 report', blocks: [{ kind: 'markdown', text: '# Q4\n\n> Watch churn\n\n---' }, { kind: 'metric', source: posts, agg: 'count' }] };

  it('is a dashboard that says it is a page, and is not auto-updated by default', () => {
    const dashboard = ok(page);

    expect(dashboard.page).toBe(true);
    expect(dashboard.autoUpdate).toBeFalsy();
  });

  it('keeps a mark that lets agents update it without a proposal', () => {
    expect(ok({ ...page, autoUpdate: true })).toMatchObject({ page: true, autoUpdate: true });
  });

  it('is not a page unless the spec says so', () => {
    expect(ok({ title: 'Plain', blocks: page.blocks }).page).toBeUndefined();
  });

  it('refuses a kind it does not know', () => {
    expect(problem({ ...page, kind: 'poster' })).toMatch(/kind must be page/);
  });
});
