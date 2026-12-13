import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Exception } from '@feega/live-edit/unlinked-colours';

export const DESIGN_CONFIG = '.feega/design.json';

const JSON_INDENT = 2;

export enum ExceptionOp {
  Add = 'add',
  Restore = 'restore'
}

type DesignConfig = Record<string, unknown> & { driftExceptions?: Exception[] };

const same = (a: Exception, b: Exception) => a.file === b.file && a.context === b.context && a.literal === b.literal;

const CHANGES: Record<ExceptionOp, (known: Exception[], list: Exception[]) => Exception[]> = {
  [ExceptionOp.Add]: (known, list) => [...known, ...list.filter((e, i) => !known.some((k) => same(k, e)) && list.findIndex((o) => same(o, e)) === i)],
  [ExceptionOp.Restore]: (known, list) => known.filter((k) => !list.some((e) => same(k, e)))
};

function parsed(text: string): DesignConfig {
  try {
    return JSON.parse(text) as DesignConfig;
  } catch {
    return {};
  }
}

export function withExceptions(text: string, op: ExceptionOp, list: Exception[]): string {
  const config = parsed(text);
  const known = config.driftExceptions ?? [];
  const next = CHANGES[op](known, list);
  if (next.length === known.length) {
    return text;
  }

  return `${JSON.stringify({ ...config, driftExceptions: next }, null, JSON_INDENT)}\n`;
}

export const configText = (root: string): Promise<string> => readFile(join(root, DESIGN_CONFIG), 'utf8').catch(() => '');

export const driftExceptions = async (root: string): Promise<Exception[]> => parsed(await configText(root)).driftExceptions ?? [];

export async function writeExceptions(root: string, op: ExceptionOp, list: Exception[]): Promise<void> {
  const before = await configText(root);
  const after = withExceptions(before, op, list);
  if (after === before) {
    return;
  }
  const path = join(root, DESIGN_CONFIG);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, after);
}

export const addException = (root: string, added: Exception): Promise<void> => writeExceptions(root, ExceptionOp.Add, [added]);
