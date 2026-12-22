import type { DiffView } from './agent-session';

const LINE_MAX = 80;
const REGION_MAX = 1500;
const ELLIPSIS = '…';

type Hunk = { line: number; removed: string[]; added: string[] };

const clip = (line: string): string => (line.length > LINE_MAX ? `${line.slice(0, LINE_MAX)}${ELLIPSIS}` : line);

const linesOf = (text: string): string[] => (text === '' ? [] : text.split('\n'));

function commonPrefix(old: string[], now: string[]): number {
  let at = 0;
  while (at < old.length && at < now.length && old[at] === now[at]) {
    at++;
  }

  return at;
}

function commonSuffix(old: string[], now: string[], start: number): number {
  let at = 0;
  while (at < old.length - start && at < now.length - start && old[old.length - 1 - at] === now[now.length - 1 - at]) {
    at++;
  }

  return at;
}

function hunksOf(old: string[], now: string[], first: number): Hunk[] {
  if (old.length > REGION_MAX || now.length > REGION_MAX) {
    return [{ line: first, removed: old, added: now }];
  }

  const rows = old.length + 1;
  const cols = now.length + 1;
  const same = new Uint16Array(rows * cols);
  for (let i = old.length - 1; i >= 0; i--) {
    for (let j = now.length - 1; j >= 0; j--) {
      same[i * cols + j] = old[i] === now[j] ? same[(i + 1) * cols + j + 1] + 1 : Math.max(same[(i + 1) * cols + j], same[i * cols + j + 1]);
    }
  }

  const hunks: Hunk[] = [];
  let open: Hunk | null = null;
  let i = 0;
  let j = 0;
  while (i < old.length || j < now.length) {
    if (i < old.length && j < now.length && old[i] === now[j]) {
      open = null;
      i++;
      j++;
      continue;
    }
    open ??= hunks[hunks.push({ line: first + j, removed: [], added: [] }) - 1];
    if (j >= now.length || (i < old.length && same[(i + 1) * cols + j] >= same[i * cols + j + 1])) {
      open.removed.push(old[i++]);
    } else {
      open.added.push(now[j++]);
    }
  }

  return hunks;
}

export function diffSummary({ path, before, after }: DiffView): string {
  const now = linesOf(after);
  if (before === null) {
    return `${path} new file, ${now.length} lines`;
  }

  const old = linesOf(before);
  const start = commonPrefix(old, now);
  const end = commonSuffix(old, now, start);
  const hunks = hunksOf(old.slice(start, old.length - end), now.slice(start, now.length - end), start + 1);
  if (!hunks.length) {
    return `${path} unchanged`;
  }

  const added = hunks.reduce((sum, hunk) => sum + hunk.added.length, 0);
  const removed = hunks.reduce((sum, hunk) => sum + hunk.removed.length, 0);
  const [head] = hunks;
  const first = [head.removed.length ? `- ${clip(head.removed[0])}` : null, head.added.length ? `+ ${clip(head.added[0])}` : null].filter((part) => part !== null).join(' ');
  const count = hunks.length === 1 ? '1 hunk' : `${hunks.length} hunks`;

  return `${path} +${added} -${removed} in ${count}, first at line ${head.line}: ${first}`;
}
