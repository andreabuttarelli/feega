import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { AgentEventKind, type AgentEvent } from '../../ai/agent-session';

export type LogRecord = { n: number; event: AgentEvent } | { n: number; answered: string };

export type LoggedEvent = { n: number; event: AgentEvent };

export const appendRecord = (path: string, record: LogRecord) => appendFileSync(path, `${JSON.stringify(record)}\n`);

const parsed = (line: string): LogRecord | null => {
  try {
    return JSON.parse(line) as LogRecord;
  } catch {
    return null;
  }
};

export const readRecords = (path: string, after: number): LogRecord[] => {
  if (!existsSync(path)) {
    return [];
  }

  return readFileSync(path, 'utf8')
    .split('\n')
    .flatMap((line) => (line ? [parsed(line)] : []))
    .flatMap((record) => (record && record.n > after ? [record] : []));
};

export const lastOf = (path: string): number => readRecords(path, 0).reduce((last, record) => Math.max(last, record.n), 0);

export const eventsOf = (records: LogRecord[]): LoggedEvent[] => {
  const answered = new Set(records.flatMap((record) => ('answered' in record ? [record.answered] : [])));

  return records.flatMap((record) => {
    if (!('event' in record)) {
      return [];
    }

    const settled = record.event.kind === AgentEventKind.Permission && answered.has(record.event.id);

    return settled ? [] : [{ n: record.n, event: record.event }];
  });
};
