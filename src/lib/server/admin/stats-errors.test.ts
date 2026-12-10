import { describe, expect, it, vi } from 'vitest';
import type { UsageRow } from '$lib/admin/usage-row';
import { loadErrors, loadTimeline, parseLogParams } from './stats-errors';
import type { UsageRowSource } from './usage-rows';

const RANGE = { preset: '7d', from: '2026-12-02', to: '2026-12-04' } as const;

let counter = 0;

const row = (event: string, errorClass: string | null, at: string, extra: Partial<UsageRow> = {}): UsageRow => ({
  id: `e${++counter}`,
  created_at: `${at}Z`,
  install_id: 'a1b2c3d4-0000',
  session_id: 's1',
  event,
  ext_version: '0.5.9',
  editor: 'npx',
  os: 'darwin',
  framework: 'next',
  country: 'IT',
  error_class: errorClass,
  error_hint: null,
  area: null,
  ci: null,
  ...extra
});

const sourceOf = (errors: UsageRow[], excluded: string[] = []): UsageRowSource => ({
  excludedInstalls: vi.fn(async () => excluded),
  since: vi.fn(),
  errorsSince: vi.fn(async () => errors),
  around: vi.fn(async () => ({ before: [], at: errors[0], after: [] }))
});

describe('parseLogParams', () => {
  it('reads filters and page from the query, defaulting to everything on page one', () => {
    expect(parseLogParams(new URLSearchParams('event=error_webview&class=Error&page=3'))).toEqual({
      filters: { event: 'error_webview', errorClass: 'Error', surface: '', os: '', framework: '' },
      page: 3
    });
    expect(parseLogParams(new URLSearchParams('page=abc')).page).toBe(1);
  });
});

describe('loadErrors', () => {
  const flood = Array.from({ length: 6 }, (_, index) => row('error_webview', 'Error.other', `2026-12-03T10:00:0${index}`));
  const rows = [...flood, row('dev_server_failed', 'timeout', '2026-12-03T11:00:00', { install_id: 'zzzzzzzz-1' }), row('dev_server_failed', 'timeout', '2026-11-30T11:00:00')];

  it('collapses the flood into one incident but keeps the event count', async () => {
    const data = await loadErrors(sourceOf(rows), RANGE, new URLSearchParams());

    expect(data.log.total).toBe(2);
    expect(data.totals).toEqual({ incidents: 2, events: 7, installs: 2 });
    expect(data.classes.find((entry) => entry.errorClass === 'Error.other')).toMatchObject({ incidents: 1, events: 6 });
  });

  it('compares with the period before the range', async () => {
    const data = await loadErrors(sourceOf(rows), RANGE, new URLSearchParams());

    expect(data.classes.find((entry) => entry.errorClass === 'timeout')).toMatchObject({ incidents: 1, previous: 1, trend: 0 });
  });

  it('never sends a full install id to the browser', async () => {
    const data = await loadErrors(sourceOf(rows), RANGE, new URLSearchParams());

    expect(JSON.stringify(data)).not.toContain('a1b2c3d4-0000');
    expect(data.log.rows[0].install).toHaveLength(8);
  });

  it('leaves out rows the exclusion hook drops', async () => {
    const data = await loadErrors(sourceOf([...rows, row('error_webview', 'Boom', '2026-12-03T12:00:00', { ci: true })]), RANGE, new URLSearchParams());

    expect(data.classes.map((entry) => entry.errorClass)).not.toContain('Boom');
  });

  it('leaves out installs the database marks internal, unless included', async () => {
    const excluded = ['zzzzzzzz-1'];
    const hidden = await loadErrors(sourceOf(rows, excluded), RANGE, new URLSearchParams());
    const shown = await loadErrors(sourceOf(rows, excluded), RANGE, new URLSearchParams('internal=include'));

    expect(hidden.totals.installs).toBe(1);
    expect(shown.totals.installs).toBe(2);
  });

  it('pages and filters the log', async () => {
    const data = await loadErrors(sourceOf(rows), RANGE, new URLSearchParams('event=dev_server_failed'));

    expect(data.log.total).toBe(1);
    expect(data.log.rows[0].event).toBe('dev_server_failed');
  });
});

describe('loadTimeline', () => {
  it('returns the install events around the row, oldest first, marking the row', async () => {
    const at = row('error_webview', 'Error', '2026-12-03T10:00:05');
    const source: UsageRowSource = {
      since: vi.fn(),
      errorsSince: vi.fn(),
      excludedInstalls: vi.fn(),
      around: vi.fn(async () => ({ before: [row('opened', null, '2026-12-03T10:00:04'), row('install', null, '2026-12-03T10:00:03')], at, after: [row('edit', null, '2026-12-03T10:00:06')] }))
    };

    const timeline = await loadTimeline(source, at.id);

    expect(timeline?.events.map((entry) => entry.event)).toEqual(['install', 'opened', 'error_webview', 'edit']);
    expect(timeline?.events.filter((entry) => entry.current)).toHaveLength(1);
  });

  it('attaches the non-null parameters of each event, without the repository name', async () => {
    const at = { ...row('error_webview', 'Error', '2026-12-03T10:00:05'), arch: 'arm64', repo_name: 'secret/repo', step: null };
    const source: UsageRowSource = { since: vi.fn(), errorsSince: vi.fn(), excludedInstalls: vi.fn(), around: vi.fn(async () => ({ before: [], at, after: [] })) };

    const timeline = await loadTimeline(source, at.id);

    expect(timeline?.events[0].params).toContainEqual({ label: 'arch', value: 'arm64' });
    expect(JSON.stringify(timeline)).not.toContain('secret');
    expect(timeline?.events[0].params.map((chip) => chip.label)).not.toContain('step');
  });

  it('is null for an unknown event', async () => {
    const source: UsageRowSource = { since: vi.fn(), errorsSince: vi.fn(), excludedInstalls: vi.fn(), around: vi.fn(async () => null) };

    expect(await loadTimeline(source, 'nope')).toBeNull();
  });
});
