import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { reportNudge, type NudgeRecord, type ReportSummary } from '../../../inspect/src/host/report-nudge';

export type NudgeRecords = { read: (dir: string) => NudgeRecord | undefined; write: (dir: string, record: NudgeRecord) => void };

export type ReportHost = {
  records: NudgeRecords;
  enabled: () => boolean;
  now: () => Date;
  rootOf: (tab: string) => string | null;
  badge: (tab: string, count: number) => void;
  notify: (text: string, tab: string) => void;
};

export function desktopReport(host: ReportHost) {
  return (tab: string, summary: ReportSummary) => {
    const root = host.rootOf(tab);
    if (!root) {
      return;
    }
    reportNudge({
      store: { load: () => host.records.read(root), save: (record) => host.records.write(root, record) },
      port: { badge: (count) => host.badge(tab, count), nudge: async (text) => host.notify(text, tab) },
      enabled: host.enabled,
      now: host.now,
      root
    })(summary);
  };
}

const readAll = (path: string): Record<string, NudgeRecord> => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return {};
  }
};

export const fileNudgeRecords = (path: string): NudgeRecords => ({
  read: (dir) => readAll(path)[dir],
  write: (dir, record) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ ...readAll(path), [dir]: record }, null, 2));
  }
});
