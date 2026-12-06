import { describe, expect, it, vi } from 'vitest';
import type { UsageRow } from '$lib/admin/usage-row';
import { loadFunnel, parseFunnelFilters } from './stats-funnel';
import type { UsageRowSource } from './usage-rows';

const RANGE = { preset: '7d', from: '2026-12-02', to: '2026-12-04' } as const;

let counter = 0;

const row = (install: string, event: string, minute: number, extra: Partial<UsageRow> = {}): UsageRow => ({
  id: `e${++counter}`,
  created_at: `2026-12-03T10:${String(minute).padStart(2, '0')}:00Z`,
  install_id: install,
  session_id: 's1',
  event,
  ext_version: '0.5.9',
  editor: 'npx',
  os: 'darwin',
  framework: 'next',
  country: 'IT',
  error_class: null,
  error_hint: null,
  area: null,
  ci: null,
  ...extra
});

const sourceOf = (rows: UsageRow[], excluded: string[] = []): UsageRowSource => ({
  since: vi.fn(async () => rows),
  errorsSince: vi.fn(),
  around: vi.fn(),
  excludedInstalls: vi.fn(async () => excluded)
});

describe('parseFunnelFilters', () => {
  it('reads surface, os and framework from the query', () => {
    expect(parseFunnelFilters(new URLSearchParams('surface=vscode&os=win32'))).toEqual({ surface: 'vscode', os: 'win32', framework: '' });
  });
});

describe('loadFunnel', () => {
  const rows = [row('a', 'install', 0), row('a', 'opened', 1), row('b', 'install', 0), row('b', 'opened', 1, { ci: true }), row('c', 'install', 0, { ci: true })];

  it('asks the source for rows since the start of the range', async () => {
    const source = sourceOf(rows);

    await loadFunnel(source, RANGE, new URLSearchParams());

    expect(source.since).toHaveBeenCalledWith('2026-12-02');
  });

  it('drops the rows the exclusion hook rejects before counting', async () => {
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams());

    expect(data.funnel.total).toBe(2);
    expect(data.funnel.nodes.find((node) => node.id === 'opened')?.count).toBe(1);
  });

  it('keeps the requested filters in the result', async () => {
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams('os=darwin'));

    expect(data.filters.os).toBe('darwin');
  });

  it('drops the installs the database marks internal by default', async () => {
    const data = await loadFunnel(sourceOf(rows, ['a']), RANGE, new URLSearchParams());

    expect(data.funnel.total).toBe(1);
  });

  it('tells the header which scope is on', async () => {
    const data = await loadFunnel(sourceOf(rows), RANGE, new URLSearchParams('internal=include'));

    expect(data.internal).toEqual({ scope: 'include', ready: true });
  });

  it('keeps internal installs when the scope is include', async () => {
    const source = sourceOf(rows, ['a']);
    const data = await loadFunnel(source, RANGE, new URLSearchParams('internal=include'));

    expect(data.funnel.total).toBe(2);
    expect(source.excludedInstalls).not.toHaveBeenCalled();
  });
});
