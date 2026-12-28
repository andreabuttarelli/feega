import { readFile, realpath } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import type { DiffView } from './ai/agent-session';

export type ChangeSpot = { file: string; line: number | null };

const OPENING_TAG = /<[A-Za-z]/;

function lineOf(content: string, before: string | null, after: string): number | null {
  const at = content.indexOf(after);
  if (at < 0) {
    return null;
  }

  const old = before?.split('\n') ?? [];
  const first = Math.max(0, after.split('\n').findIndex((row, i) => row !== old[i]));
  const rows = content.split('\n');
  let line = content.slice(0, at).split('\n').length + first;
  while (line > 1 && !OPENING_TAG.test(rows[line - 1])) {
    line--;
  }

  return line;
}

export async function spotOf(root: string, diff: DiffView): Promise<ChangeSpot | null> {
  const full = await realpath(diff.path).catch(() => null);
  if (!full) {
    return null;
  }

  const file = relative(await realpath(root), full).split(sep).join('/');
  if (file.startsWith('..')) {
    return null;
  }

  return { file, line: lineOf(await readFile(full, 'utf8'), diff.before, diff.after) };
}
