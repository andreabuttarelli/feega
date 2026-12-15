export type ReportSummary = { total: number; page: string; reason: string };

export type Notified = { day: string; hash: string };

export type NudgeRecord = { root: string; summary: ReportSummary; notified: Notified | null };

export type NudgeStore = { load: () => NudgeRecord | undefined; save: (record: NudgeRecord) => unknown };

export type NudgePort = { badge: (count: number) => void; nudge: (text: string) => Promise<unknown> };

export type NudgeDeps = { store: NudgeStore; port: NudgePort; enabled: () => boolean; now: () => Date; root: string };

const dayOf = (now: Date) => now.toLocaleDateString('en-CA');

const hashOf = ({ total, page, reason }: ReportSummary) => `${total}|${page}|${reason}`;

export function shouldNotify(last: Notified | null, report: ReportSummary, now: Date): boolean {
  if (report.total === 0) {
    return false;
  }
  if (last === null) {
    return true;
  }

  return last.day !== dayOf(now) && last.hash !== hashOf(report);
}

const textOf = ({ total, page, reason }: ReportSummary) => `Feega found ${total} ${total === 1 ? 'thing' : 'things'} to improve on ${page}: ${reason}`;

export function reportNudge({ store, port, enabled, now, root }: NudgeDeps) {
  return (summary: ReportSummary) => {
    const kept = store.load();
    const last = kept?.root === root ? kept.notified : null;
    const speak = enabled() && shouldNotify(last, summary, now());

    port.badge(summary.total);
    void store.save({ root, summary, notified: speak ? { day: dayOf(now()), hash: hashOf(summary) } : last });
    if (speak) {
      void port.nudge(textOf(summary));
    }
  };
}
