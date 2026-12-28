import type { FileChange } from '@feega/live-edit/files';
import { DiffLineKind, type DiffHunk, type DiffLine, type FileDiff } from '../messages';

export const MAX_DIFF_LINES = 200;

const CONTEXT = 3;
const MAX_CELLS = 1_000_000;
const DUPLICATE = -1;
const MINUS = '−';
const ARROW = '→';
const CLASS_TOKEN = /^[\w:[\]./%#()-]+$/;
const UPPER = /[A-Z]/g;

enum Sides {
  Exact,
  Include
}

type Op = { kind: DiffLineKind; text: string };

const lineOf = (kind: DiffLineKind, text: string): Op => ({ kind, text });

const replaced = (was: string[], now: string[]): Op[] => [...was.map((t) => lineOf(DiffLineKind.Removed, t)), ...now.map((t) => lineOf(DiffLineKind.Added, t))];

function onceAt(lines: string[]): Map<string, number> {
  const seen = new Map<string, number>();
  lines.forEach((text, at) => seen.set(text, seen.has(text) ? DUPLICATE : at));

  return seen;
}

function anchorsOf(was: string[], now: string[]): [number, number][] {
  const inWas = onceAt(was);
  const inNow = onceAt(now);
  const pairs: [number, number][] = [];
  inWas.forEach((i, text) => {
    const j = inNow.get(text);
    if (i !== DUPLICATE && j !== undefined && j !== DUPLICATE) {
      pairs.push([i, j]);
    }
  });
  pairs.sort((a, b) => a[0] - b[0]);

  const tails: number[] = [];
  const back: number[] = new Array(pairs.length).fill(-1);
  for (let k = 0; k < pairs.length; k++) {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (pairs[tails[mid]][1] < pairs[k][1]) {
        low = mid + 1;
      } else {
        high = mid;
      }
    }
    back[k] = low > 0 ? tails[low - 1] : -1;
    tails[low] = k;
  }

  const kept: [number, number][] = [];
  for (let k = tails.length ? tails[tails.length - 1] : -1; k >= 0; k = back[k]) {
    kept.push(pairs[k]);
  }

  return kept.reverse();
}

function anchoredOps(was: string[], now: string[]): Op[] {
  const anchors = anchorsOf(was, now);
  if (anchors.length === 0) {
    return replaced(was, now);
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  for (const [ai, aj] of anchors) {
    ops.push(...middleOps(was.slice(i, ai), now.slice(j, aj)));
    ops.push(lineOf(DiffLineKind.Context, was[ai]));
    i = ai + 1;
    j = aj + 1;
  }

  return [...ops, ...middleOps(was.slice(i), now.slice(j))];
}

function middleOps(was: string[], now: string[]): Op[] {
  if (was.length === 0 || now.length === 0) {
    return replaced(was, now);
  }
  if (was.length * now.length > MAX_CELLS) {
    return anchoredOps(was, now);
  }
  const width = now.length + 1;
  const table = new Uint32Array((was.length + 1) * width);
  for (let i = was.length - 1; i >= 0; i--) {
    for (let j = now.length - 1; j >= 0; j--) {
      table[i * width + j] = was[i] === now[j] ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }

  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < was.length && j < now.length) {
    if (was[i] === now[j]) {
      ops.push(lineOf(DiffLineKind.Context, was[i]));
      i++;
      j++;
      continue;
    }
    if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
      ops.push(lineOf(DiffLineKind.Removed, was[i++]));
      continue;
    }
    ops.push(lineOf(DiffLineKind.Added, now[j++]));
  }
  was.slice(i).forEach((t) => ops.push(lineOf(DiffLineKind.Removed, t)));
  now.slice(j).forEach((t) => ops.push(lineOf(DiffLineKind.Added, t)));

  return ops;
}

function opsOf(before: string, after: string): Op[] {
  const was = before.split('\n');
  const now = after.split('\n');
  let head = 0;
  while (head < was.length && head < now.length && was[head] === now[head]) {
    head++;
  }
  let tail = 0;
  while (tail < was.length - head && tail < now.length - head && was[was.length - 1 - tail] === now[now.length - 1 - tail]) {
    tail++;
  }

  const same = (lines: string[]) => lines.map((t) => lineOf(DiffLineKind.Context, t));

  return [...same(was.slice(0, head)), ...middleOps(was.slice(head, was.length - tail), now.slice(head, now.length - tail)), ...same(was.slice(was.length - tail))];
}

function numbered(ops: Op[]): DiffLine[] {
  let old = 0;
  let now = 0;

  return ops.map(({ kind, text }) => {
    const isOld = kind !== DiffLineKind.Added;
    const isNow = kind !== DiffLineKind.Removed;
    old += isOld ? 1 : 0;
    now += isNow ? 1 : 0;

    return { kind, old: isOld ? old : null, now: isNow ? now : null, text };
  });
}

export const linesOf = (before: string, after: string): DiffLine[] => numbered(opsOf(before, after));

function hunksOf(lines: DiffLine[]): DiffHunk[] {
  const changed = lines.flatMap((line, at) => (line.kind === DiffLineKind.Context ? [] : [at]));
  const hunks: DiffHunk[] = [];
  let from = -1;
  let to = -1;
  for (const at of changed) {
    const start = Math.max(0, at - CONTEXT);
    if (from >= 0 && start <= to + 1) {
      to = Math.min(lines.length - 1, at + CONTEXT);
      continue;
    }
    if (from >= 0) {
      hunks.push({ lines: lines.slice(from, to + 1) });
    }
    from = start;
    to = Math.min(lines.length - 1, at + CONTEXT);
  }
  if (from >= 0) {
    hunks.push({ lines: lines.slice(from, to + 1) });
  }

  return hunks;
}

function capped(hunks: DiffHunk[]): { hunks: DiffHunk[]; truncated: boolean } {
  let room = MAX_DIFF_LINES;
  const kept: DiffHunk[] = [];
  for (const hunk of hunks) {
    if (room <= 0) {
      return { hunks: kept, truncated: true };
    }
    const lines = hunk.lines.slice(0, room);
    room -= lines.length;
    kept.push({ lines });
  }
  const total = hunks.reduce((sum, h) => sum + h.lines.length, 0);

  return { hunks: kept, truncated: total > MAX_DIFF_LINES };
}

export function fileDiffOf({ path, before, after, encoding }: FileChange): FileDiff | null {
  if (encoding || before === after) {
    return null;
  }
  const lines = linesOf(before, after);
  const count = (kind: DiffLineKind) => lines.filter((l) => l.kind === kind).length;
  const { hunks, truncated } = capped(hunksOf(lines));

  return { path, added: count(DiffLineKind.Added), removed: count(DiffLineKind.Removed), hunks, ...(truncated ? { truncated } : {}) };
}

export const diffsOf = (changes: FileChange[]): FileDiff[] => changes.map(fileDiffOf).filter((d): d is FileDiff => d !== null);

export const diffStat = ({ path, added, removed }: FileDiff): string => `${path.split('/').pop()} +${added} ${MINUS}${removed}`;

const kebab = (prop: string) => prop.replace(UPPER, (c) => `-${c.toLowerCase()}`);

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const textsOf = (hunks: DiffHunk[], kind: DiffLineKind) => hunks.flatMap((h) => h.lines.filter((l) => l.kind === kind).map((l) => l.text));

function declared(prop: string, texts: string[], sides: Sides): string | null {
  const suffix = sides === Sides.Include ? '(?:-[a-z-]+)?' : '';
  const rule = new RegExp(`(?:^|[\\s;{])${escaped(kebab(prop))}${suffix}\\s*:\\s*([^;}]+)`);
  for (const text of texts) {
    const found = text.match(rule);
    if (found) {
      return found[1].trim();
    }
  }

  return null;
}

function swappedTokens(was: string[], now: string[]): string | null {
  if (was.length !== 1 || now.length !== 1) {
    return null;
  }
  const before = was[0].split(/\s+/);
  const after = now[0].split(/\s+/);
  const gone = before.filter((t) => !after.includes(t));
  const came = after.filter((t) => !before.includes(t));
  const classLike = [...gone, ...came].every((t) => CLASS_TOKEN.test(t));

  return gone.length && came.length && classLike ? `${gone.join(' ')} ${ARROW} ${came.join(' ')}` : null;
}

export function summaryOf(prop: string, value: string, hunks: DiffHunk[]): string {
  const removed = textsOf(hunks, DiffLineKind.Removed);
  const added = textsOf(hunks, DiffLineKind.Added);
  const was = declared(prop, removed, Sides.Exact);
  const now = declared(prop, added, Sides.Exact);
  if (was !== null && now !== null && was !== now) {
    return `${prop} ${was} ${ARROW} ${now}`;
  }
  const sided = declared(prop, added, Sides.Include);
  if (was === null && sided !== null) {
    return `${prop} added: ${sided}`;
  }

  return swappedTokens(removed, added) ?? `${prop} ${ARROW} ${value}`;
}

export function reviewOf({ prop, value }: { prop: string; value: string }, files: FileChange[]): { summary: string; diffs: FileDiff[] } {
  const diffs = diffsOf(files);

  return { summary: summaryOf(prop, value, diffs.flatMap((d) => d.hunks)), diffs };
}
