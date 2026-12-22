import { ItemKind, type Item } from '../host/ai/transcript';
import type { DiffView, ToolView } from '../host/ai/agent-session';
import { ToolStatus } from '../host/ai/agent-session';

const WORKING = 'Working…';

const basename = (path: string): string => path.split('/').at(-1) ?? path;

const ACTIVITY: Record<string, (tool: ToolView) => string> = {
  edit: (tool) => (tool.diffs[0] ? `Editing ${basename(tool.diffs[0].path)}…` : 'Editing files…'),
  delete: () => 'Removing files…',
  move: () => 'Moving files…',
  read: () => 'Reading files…',
  search: () => 'Searching…',
  execute: () => 'Running a command…',
  fetch: () => 'Fetching…',
  think: () => 'Thinking…',
  compact: () => 'Compacting conversation…'
};

const waitingOn = (tool: ToolView): string => (tool.title ? `Waiting for ${tool.title}…` : WORKING);

export const activityOf = (items: Item[]): string => {
  const turn = items.slice(items.findLastIndex((item) => item.kind === ItemKind.User) + 1);
  const asking = turn.findLast((item) => item.kind === ItemKind.Permission && item.answer === undefined);
  if (asking?.kind === ItemKind.Permission) {
    return `Waiting for your answer on ${asking.tool.title}…`;
  }
  const running = turn.findLast((item) => item.kind === ItemKind.Tool && (item.tool.status === ToolStatus.Pending || item.tool.status === ToolStatus.Running));
  if (running?.kind !== ItemKind.Tool) {
    return WORKING;
  }

  return (ACTIVITY[running.tool.kind] ?? waitingOn)(running.tool);
};

const merged = (diffs: DiffView[]): DiffView[] => {
  const byPath = new Map<string, DiffView>();
  diffs.forEach((diff) => {
    const first = byPath.get(diff.path);
    byPath.set(diff.path, first ? { ...diff, before: first.before } : diff);
  });

  return [...byPath.values()];
};

export const changesAt = (items: Item[]): Map<number, DiffView[]> => {
  const turns = new Map<number, DiffView[]>();
  let turn: DiffView[] = [];

  items.forEach((item, at) => {
    if (item.kind === ItemKind.User) {
      turn = [];
    }
    if (item.kind === ItemKind.Tool && item.tool.status !== ToolStatus.Failed) {
      turn.push(...item.tool.diffs);
    }
    const next = items[at + 1];
    const ends = next === undefined || next.kind === ItemKind.User;
    if (ends && turn.length) {
      turns.set(at, merged(turn));
    }
  });

  return turns;
};
