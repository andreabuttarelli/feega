import { describe, expect, it } from 'vitest';
import { NO_HINT, collapseFloods, dailyByClass, isErrorRow, pageLog, topClasses, trendOf } from './errors';
import type { UsageRow } from './usage-row';

let counter = 0;

const row = (event: string, errorClass: string | null, at: string, extra: Partial<UsageRow> = {}): UsageRow => ({
  id: `e${++counter}`,
  created_at: `${at}Z`,
  install_id: 'inst-a',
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

describe('isErrorRow', () => {
  it('recognises the failure events by name', () => {
    expect(isErrorRow(row('dev_server_failed', null, '2026-12-02T10:00:00'))).toBe(true);
    expect(isErrorRow(row('framework_unsupported', null, '2026-12-02T10:00:00'))).toBe(true);
    expect(isErrorRow(row('no_project', null, '2026-12-02T10:00:00'))).toBe(true);
    expect(isErrorRow(row('error_webview', null, '2026-12-02T10:00:00'))).toBe(true);
  });

  it('recognises any event that carries an error class', () => {
    expect(isErrorRow(row('something_new', 'boom', '2026-12-02T10:00:00'))).toBe(true);
  });

  it('leaves ordinary events out', () => {
    expect(isErrorRow(row('edit', null, '2026-12-02T10:00:00'))).toBe(false);
  });
});

describe('collapseFloods', () => {
  it('folds the same install, session and class into one row with a count', () => {
    const flood = Array.from({ length: 5 }, (_, index) => row('error_webview', 'Error.other', `2026-12-02T10:00:0${index}`));
    const rows = collapseFloods(flood);

    expect(rows).toHaveLength(1);
    expect(rows[0].count).toBe(5);
    expect(rows[0].firstAt).toBe('2026-12-02T10:00:00Z');
    expect(rows[0].lastAt).toBe('2026-12-02T10:00:04Z');
  });

  it('keeps different classes, sessions and installs apart', () => {
    const rows = collapseFloods([
      row('error_webview', 'Error', '2026-12-02T10:00:00'),
      row('error_webview', 'TypeError', '2026-12-02T10:00:01'),
      row('error_webview', 'Error', '2026-12-02T10:00:02', { session_id: 's2' }),
      row('error_webview', 'Error', '2026-12-02T10:00:03', { install_id: 'inst-b' })
    ]);

    expect(rows).toHaveLength(4);
  });

  it('lists the most recent first and keeps the id of the latest event', () => {
    const rows = collapseFloods([row('dev_server_failed', 'timeout', '2026-12-02T09:00:00'), row('error_webview', 'Error', '2026-12-02T11:00:00'), row('error_webview', 'Error', '2026-12-02T12:00:00', { id: 'last' })]);

    expect(rows.map((entry) => entry.event)).toEqual(['error_webview', 'dev_server_failed']);
    expect(rows[0].id).toBe('last');
  });

  it('names a missing class unknown', () => {
    expect(collapseFloods([row('no_project', null, '2026-12-02T10:00:00')])[0].errorClass).toBe('unknown');
  });
});

describe('topClasses', () => {
  const current = collapseFloods([
    row('dev_server_failed', 'timeout', '2026-12-02T10:00:00'),
    row('dev_server_failed', 'timeout', '2026-12-03T10:00:00', { install_id: 'inst-b', os: 'win32' }),
    row('dev_server_failed', 'timeout', '2026-12-04T10:00:00', { install_id: 'inst-c', os: 'win32' }),
    row('dev_server_failed', 'missing_module', '2026-12-04T11:00:00')
  ]);
  const previous = collapseFloods([row('dev_server_failed', 'timeout', '2026-11-20T10:00:00')]);
  const table = topClasses(current, previous);

  it('ranks classes by incidents with installs, first and last seen', () => {
    expect(table[0]).toMatchObject({ errorClass: 'timeout', incidents: 3, installs: 3, firstAt: '2026-12-02T10:00:00Z', lastAt: '2026-12-04T10:00:00Z' });
    expect(table[1].errorClass).toBe('missing_module');
  });

  it('names the main surface, os and framework', () => {
    expect(table[0]).toMatchObject({ surface: 'npx', os: 'win32', framework: 'next' });
  });

  it('compares with the previous period', () => {
    expect(table[0].previous).toBe(1);
    expect(table[0].trend).toBe(200);
    expect(table[1].trend).toBeNull();
  });

  it('counts raw events next to incidents', () => {
    const flooded = topClasses(collapseFloods(Array.from({ length: 4 }, (_, index) => row('error_webview', 'Error', `2026-12-02T10:00:0${index}`))), []);

    expect(flooded[0]).toMatchObject({ incidents: 1, events: 4 });
  });
});

describe('trendOf', () => {
  it('is the percent change, null when there was nothing before', () => {
    expect(trendOf(3, 1)).toBe(200);
    expect(trendOf(1, 2)).toBe(-50);
    expect(trendOf(2, 0)).toBeNull();
  });
});

describe('dailyByClass', () => {
  const rows = collapseFloods([
    row('dev_server_failed', 'timeout', '2026-12-02T10:00:00'),
    row('dev_server_failed', 'timeout', '2026-12-02T11:00:00', { install_id: 'b' }),
    row('no_project', 'no_package', '2026-12-04T10:00:00'),
    row('error_webview', 'rare', '2026-12-04T10:00:00')
  ]);

  it('has one entry per day of the range, empty days included', () => {
    const chart = dailyByClass(rows, { from: '2026-12-02', to: '2026-12-04' }, 5);

    expect(chart.days.map((entry) => entry.day)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04']);
    expect(chart.days[1].total).toBe(0);
    expect(chart.days[0].byClass.timeout).toBe(2);
  });

  it('folds the classes beyond the limit into other', () => {
    const chart = dailyByClass(rows, { from: '2026-12-02', to: '2026-12-04' }, 2);

    expect(chart.classes).toEqual(['timeout', 'no_package', 'other']);
    expect(chart.days[2].byClass.other).toBe(1);
  });
});

describe('the other bucket', () => {
  const rows = collapseFloods([
    row('dev_server_failed', 'timeout', '2026-12-04T09:00:00'),
    row('dev_server_failed', 'timeout', '2026-12-04T09:30:00', { install_id: 'c' }),
    row('no_project', 'no_package', '2026-12-04T10:00:00'),
    row('error_webview', 'rare', '2026-12-04T10:00:00'),
    row('error_webview', 'rarer', '2026-12-04T10:00:00', { install_id: 'b' }),
    row('error_webview', 'rarer', '2026-12-04T10:00:00', { install_id: 'd' })
  ]);

  it('lists the classes folded into it, with their counts', () => {
    const chart = dailyByClass(rows, { from: '2026-12-04', to: '2026-12-04' }, 1);

    expect(chart.days[0].byClass.other).toBe(4);
    expect(chart.days[0].inOther).toEqual({ timeout: 2, no_package: 1, rare: 1 });
  });

  it('lists nothing when every class is shown', () => {
    expect(dailyByClass(rows, { from: '2026-12-04', to: '2026-12-04' }, 9).days[0].inOther).toEqual({});
  });
});

describe('the hint of an incident', () => {
  it('is the first one an event of the incident sent', () => {
    const [incident] = collapseFloods([row('ai_session_error', 'agent_crashed', '2026-12-04T10:00:00'), row('ai_session_error', 'agent_crashed', '2026-12-04T10:01:00', { error_hint: 'the agent exited (#): boom' })]);

    expect(incident.hint).toBe('the agent exited (#): boom');
  });

  it('says so when no event sent one', () => {
    const [incident] = collapseFloods([row('error_webview', 'unknown', '2026-12-04T10:00:00')]);

    expect(incident.hint).toBeNull();
    expect(NO_HINT).toBe('no description (sent by an older version)');
  });
});

describe('pageLog', () => {
  const rows = collapseFloods(
    Array.from({ length: 25 }, (_, index) => row(index % 2 ? 'dev_server_failed' : 'error_webview', index % 2 ? 'timeout' : 'Error', `2026-12-02T10:${String(index).padStart(2, '0')}:00`, { install_id: `i${index}`, editor: index < 5 ? 'vscode' : 'npx' }))
  );

  it('returns one page of the requested size, newest first', () => {
    const page = pageLog(rows, { event: '', errorClass: '', surface: '', os: '', framework: '' }, 1, 10);

    expect(page.rows).toHaveLength(10);
    expect(page.total).toBe(25);
    expect(page.pages).toBe(3);
    expect(page.rows[0].lastAt > page.rows[9].lastAt).toBe(true);
  });

  it('returns the short last page', () => {
    expect(pageLog(rows, { event: '', errorClass: '', surface: '', os: '', framework: '' }, 3, 10).rows).toHaveLength(5);
  });

  it('clamps a page out of range', () => {
    const page = pageLog(rows, { event: '', errorClass: '', surface: '', os: '', framework: '' }, 99, 10);

    expect(page.page).toBe(3);
  });

  it('filters before paging', () => {
    const page = pageLog(rows, { event: 'dev_server_failed', errorClass: '', surface: 'npx', os: '', framework: '' }, 1, 10);

    expect(page.total).toBe(rows.filter((entry) => entry.event === 'dev_server_failed' && entry.surface === 'npx').length);
    expect(page.rows.every((entry) => entry.event === 'dev_server_failed')).toBe(true);
  });
});
