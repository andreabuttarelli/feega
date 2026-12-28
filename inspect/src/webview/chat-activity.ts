import { doingOf } from '../host/governance/action-class';
import { ItemKind, type ConnectAction, type Item } from '../host/ai/transcript';
import { MessageOrigin } from '../messages';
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

const ASKING = 'Waiting for your answer…';
const UNKNOWN_TOOL = 'Using a tool…';

function waitingOn({ title }: ToolView): string {
  const doing = doingOf(title);

  return doing ? `${doing}…` : title ? UNKNOWN_TOOL : WORKING;
}

export const activityOf = (items: Item[]): string => {
  const turn = items.slice(items.findLastIndex((item) => item.kind === ItemKind.User) + 1);
  const asking = turn.findLast((item) => item.kind === ItemKind.Permission && item.answer === undefined);
  if (asking?.kind === ItemKind.Permission) {
    return ASKING;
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

export const takeBackAt = (items: Item[], at: number): string | undefined => {
  const asked = items.slice(0, at + 1).findLast((item) => item.kind === ItemKind.User);

  return asked?.kind === ItemKind.User ? asked.takeBack : undefined;
};

export const connectsAt = (items: Item[]): Map<number, ConnectAction[][]> => {
  const cards = new Map<number, ConnectAction[][]>();
  let waiting: { at: number; connect: ConnectAction[]; byFeega: boolean }[] = [];

  items.forEach((item, at) => {
    if (item.kind === ItemKind.User && item.connect) {
      waiting.push({ at, connect: item.connect, byFeega: item.origin === MessageOrigin.Feega });
    }
    if (item.kind === ItemKind.Agent && waiting.length) {
      const answered = waiting.filter((task) => task.byFeega).map((task) => task.connect);
      answered.length && cards.set(at, answered);
      waiting = [];
    }
  });
  waiting.forEach((task) => cards.set(task.at, [task.connect]));

  return cards;
};

const LOOKING = new Set(['read', 'search', 'fetch']);

export type Steps = { looked: number; changed: number; titles: string[] };

export const stepsAt = (items: Item[]): Map<number, Steps> => {
  const turns = new Map<number, Steps>();
  const changed = changesAt(items);
  let tools: ToolView[] = [];

  items.forEach((item, at) => {
    if (item.kind === ItemKind.User) {
      tools = [];
    }
    if (item.kind === ItemKind.Tool) {
      tools.push(item.tool);
    }
    const next = items[at + 1];
    const ends = next === undefined || next.kind === ItemKind.User;
    if (ends && tools.length) {
      turns.set(at, { looked: tools.filter((tool) => LOOKING.has(tool.kind)).length, changed: changed.get(at)?.length ?? 0, titles: tools.map((tool) => doingOf(tool.title) ?? tool.title) });
    }
  });

  return turns;
};

export const stepsLine = ({ looked, changed }: Steps): string => {
  const parts = [looked ? `looked at ${looked} ${looked === 1 ? 'file' : 'files'}` : '', changed ? `changed ${changed}` : ''].filter(Boolean);

  return parts.join(', ');
};
