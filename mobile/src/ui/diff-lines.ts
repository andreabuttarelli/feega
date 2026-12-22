import type { Diff } from '../transport/types';

export type ChangedLine = { added: boolean; text: string };

const MAX_LINES = 8;

export function changedLines(diff: Diff): ChangedLine[] {
  const before = diff.before === null ? [] : diff.before.split('\n');
  const after = diff.after.split('\n');
  const removed = before.filter((line) => !after.includes(line)).map((text) => ({ added: false, text }));
  const added = after.filter((line) => !before.includes(line)).map((text) => ({ added: true, text }));

  return [...removed, ...added].slice(0, MAX_LINES);
}
