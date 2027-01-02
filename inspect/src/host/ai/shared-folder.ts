import { readFile, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { AgentEventKind, ToolStatus, type AgentEvent, type DiffView, type ToolView } from './agent-session';
import { WRITE_KINDS } from './step';
import { ItemKind, type Item } from './transcript';

const inside = (root: string, path: string): boolean => {
  const rel = relative(root, resolve(root, path));

  return !rel.startsWith('..') && !isAbsolute(rel);
};

const isWrite = ({ kind, status }: ToolView): boolean => WRITE_KINDS.has(kind) && status !== ToolStatus.Failed;

export function writesIn(root: string, event: AgentEvent): boolean {
  if (event.kind !== AgentEventKind.Tool || !isWrite(event.tool)) {
    return false;
  }
  const paths = [...event.tool.diffs.map(({ path }) => path), ...(event.tool.paths ?? [])];

  return paths.length === 0 || paths.some((path) => inside(root, path));
}

async function putBack(root: string, { path, before, after }: DiffView): Promise<void> {
  const file = resolve(root, path);
  const now = await readFile(file, 'utf8').catch(() => null);
  if (now === null) {
    return;
  }
  if (before === null) {
    return now === after ? rm(file) : undefined;
  }
  const at = now.indexOf(after);
  if (after === '' || at === -1 || at !== now.lastIndexOf(after)) {
    return;
  }

  await writeFile(file, now.slice(0, at) + before + now.slice(at + after.length));
}

export async function putBackEdits(root: string, items: Item[]): Promise<void> {
  const diffs = items.flatMap((item) => (item.kind === ItemKind.Tool && isWrite(item.tool) ? item.tool.diffs : [])).filter(({ path }) => inside(root, path));
  for (const diff of diffs.reverse()) {
    await putBack(root, diff);
  }
}
