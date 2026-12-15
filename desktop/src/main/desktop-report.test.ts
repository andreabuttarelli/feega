import { describe, expect, it } from 'vitest';
import type { NudgeRecord, ReportSummary } from '../../../inspect/src/host/report-nudge';
import { desktopReport, type ReportHost } from './desktop-report';

const summary: ReportSummary = { total: 3, page: '/pricing', reason: 'Broken link' };
const NOON = new Date(2026, 11, 15, 12);

function setup({ enabled = true, root = '/work/shop' as string | null } = {}) {
  const records = new Map<string, NudgeRecord>();
  const badges: [string, number][] = [];
  const notes: { text: string; tab: string }[] = [];
  const host: ReportHost = {
    records: { read: (dir) => records.get(dir), write: (dir, record) => void records.set(dir, record) },
    enabled: () => enabled,
    now: () => NOON,
    rootOf: () => root,
    badge: (tab, count) => void badges.push([tab, count]),
    notify: (text, tab) => void notes.push({ text, tab })
  };

  return { report: desktopReport(host), badges, notes, records };
}

describe('desktop report', () => {
  it('badges the tab and notifies once for a new problem', () => {
    const t = setup();

    t.report('tab-1', summary);

    expect(t.badges).toEqual([['tab-1', 3]]);
    expect(t.notes).toEqual([{ text: 'Feega found 3 things to improve on /pricing: Broken link', tab: 'tab-1' }]);
  });

  it('does not notify a second time the same day', () => {
    const t = setup();

    t.report('tab-1', summary);
    t.report('tab-1', { ...summary, total: 5 });

    expect(t.notes).toHaveLength(1);
    expect(t.badges).toEqual([['tab-1', 3], ['tab-1', 5]]);
  });

  it('keeps the badge but stays silent when the setting is off', () => {
    const t = setup({ enabled: false });

    t.report('tab-1', summary);

    expect(t.badges).toEqual([['tab-1', 3]]);
    expect(t.notes).toEqual([]);
  });

  it('keeps one record per project', () => {
    const t = setup();

    t.report('tab-1', summary);

    expect([...t.records.keys()]).toEqual(['/work/shop']);
  });

  it('ignores a tab that has no project', () => {
    const t = setup({ root: null });

    t.report('tab-1', summary);

    expect(t.badges).toEqual([]);
  });
});
