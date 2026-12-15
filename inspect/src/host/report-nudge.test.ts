import { describe, expect, it, vi } from 'vitest';
import { reportNudge, shouldNotify, type Notified, type NudgeStore, type ReportSummary } from './report-nudge';

const summary = (over: Partial<ReportSummary> = {}): ReportSummary => ({ total: 3, page: 'Landing', reason: 'Broken link', ...over });
const MORNING = new Date(2026, 11, 15, 9);
const EVENING = new Date(2026, 11, 15, 21);
const NEXT_DAY = new Date(2026, 11, 16, 9);
const notifiedOn = (now: Date, report = summary()): Notified => ({ day: now.toLocaleDateString('en-CA'), hash: `${report.total}|${report.page}|${report.reason}` });

describe('shouldNotify', () => {
  it('says nothing when there is nothing to improve', () => {
    expect(shouldNotify(null, summary({ total: 0 }), MORNING)).toBe(false);
  });

  it('speaks the first time there is something', () => {
    expect(shouldNotify(null, summary(), MORNING)).toBe(true);
  });

  it('speaks once a day at most, even when the report changed', () => {
    expect(shouldNotify(notifiedOn(MORNING), summary({ total: 5 }), EVENING)).toBe(false);
  });

  it('stays quiet the next day when nothing changed', () => {
    expect(shouldNotify(notifiedOn(MORNING), summary(), NEXT_DAY)).toBe(false);
  });

  it('speaks the next day when the report changed', () => {
    expect(shouldNotify(notifiedOn(MORNING), summary({ total: 2 }), NEXT_DAY)).toBe(true);
  });
});

function setup(options: { enabled?: boolean; now?: Date } = {}) {
  const kept: { value: ReturnType<NudgeStore['load']> } = { value: undefined };
  const store: NudgeStore = { load: () => kept.value, save: (value) => void (kept.value = value) };
  const port = { badge: vi.fn(), nudge: vi.fn(async (_text: string) => undefined) };
  const nudge = reportNudge({ store, port, enabled: () => options.enabled ?? true, now: () => options.now ?? MORNING, root: '/app' });

  return { kept, port, nudge };
}

describe('reportNudge', () => {
  it('badges the count and keeps the latest summary', () => {
    const { kept, port, nudge } = setup();

    nudge(summary());

    expect(port.badge).toHaveBeenCalledWith(3);
    expect(kept.value?.summary).toEqual(summary());
  });

  it('names the page and the top reason in the message', () => {
    const { port, nudge } = setup();

    nudge(summary());

    expect(port.nudge).toHaveBeenCalledWith('Feega found 3 things to improve on Landing: Broken link');
  });

  it('says thing in the singular', () => {
    const { port, nudge } = setup();

    nudge(summary({ total: 1 }));

    expect(port.nudge).toHaveBeenCalledWith('Feega found 1 thing to improve on Landing: Broken link');
  });

  it('does not repeat the same day', () => {
    const { port, nudge } = setup();

    nudge(summary());
    nudge(summary({ total: 4 }));

    expect(port.nudge).toHaveBeenCalledTimes(1);
  });

  it('keeps the badge but stays quiet when the setting is off', () => {
    const { port, nudge } = setup({ enabled: false });

    nudge(summary());

    expect(port.badge).toHaveBeenCalledWith(3);
    expect(port.nudge).not.toHaveBeenCalled();
  });

  it('clears the badge when the project is clean', () => {
    const { port, nudge } = setup();

    nudge(summary({ total: 0 }));

    expect(port.badge).toHaveBeenCalledWith(0);
    expect(port.nudge).not.toHaveBeenCalled();
  });
});
