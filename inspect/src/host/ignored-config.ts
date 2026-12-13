import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IgnoreOp, type Ignored } from '../messages';

export const IGNORED_CONFIG = '.feega/ignored.json';

const JSON_INDENT = 2;

type IgnoredConfig = Record<string, unknown> & { ignored?: Ignored[] };

const CHANGES: Record<IgnoreOp, (known: Ignored[], list: Ignored[]) => Ignored[]> = {
  [IgnoreOp.Add]: (known, list) => [...known, ...list.filter((one, i) => !known.some((k) => k.id === one.id) && list.findIndex((o) => o.id === one.id) === i)],
  [IgnoreOp.Restore]: (known, list) => known.filter((k) => !list.some((one) => one.id === k.id))
};

function parsed(text: string): IgnoredConfig {
  try {
    return JSON.parse(text) as IgnoredConfig;
  } catch {
    return {};
  }
}

export function withIgnored(text: string, op: IgnoreOp, list: Ignored[]): string {
  const config = parsed(text);
  const known = config.ignored ?? [];
  const next = CHANGES[op](known, list);
  if (next.length === known.length) {
    return text;
  }

  return `${JSON.stringify({ ...config, ignored: next }, null, JSON_INDENT)}\n`;
}

export const ignoredText = (root: string): Promise<string> => readFile(join(root, IGNORED_CONFIG), 'utf8').catch(() => '');

export const ignoredProblems = async (root: string): Promise<Ignored[]> => parsed(await ignoredText(root)).ignored ?? [];
