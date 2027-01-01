import { connectsAt as sharedConnectsAt } from '../../../packages/chat-mirror/src';
import { doingOf } from '../host/governance/action-class';
import { ItemKind, type ConnectAction, type Item } from '../host/ai/transcript';
import type { DiffView, ToolView } from '../host/ai/agent-session';
import { ToolStatus } from '../host/ai/agent-session';

const MAX_LINE = 70;
const MAX_COMMAND_WORDS = 4;
const PLAN_NOW = 'in_progress';
const SETUP_STEP = /^(?:(?:cd|export|set|source|mkdir|sleep|echo)\b[^&;|]*|\w+=\S*)\s*(?:&&|;|\n)\s*/;
const ENV_PREFIX = /^(?:\w+=\S*\s+)+/;
const MCP_TITLE = /^mcp__(.+?)__(.+)$/;
const THOUGHT_TITLE = /\*\*([^*\n]+)\*\*/g;

const STARTING = 'Reading your request…';
const ANSWERING = 'Writing the answer…';
const THINKING = 'Thinking…';
const REVIEWING = 'Looking at the result…';
const ASKING = 'Waiting for your answer…';
const COMMAND = 'Running a command…';

const basename = (path: string): string => path.split('/').filter(Boolean).at(-1) ?? path;

const lineOf = (text: string): string => {
  const flat = text.replace(/\s+/g, ' ').trim().replace(/[.…]+$/, '');

  return `${flat.length > MAX_LINE ? flat.slice(0, MAX_LINE).trimEnd() : flat}…`;
};

const inputOf = ({ input }: ToolView, ...names: string[]): string | null => {
  const found = names.map((name) => input?.[name]).find((value) => typeof value === 'string' && value.trim() !== '');

  return typeof found === 'string' ? found : null;
};

const bareCommand = (command: string): string => {
  const next = command.replace(SETUP_STEP, '');

  return next === command || next === '' ? command.replace(ENV_PREFIX, '') : bareCommand(next);
};

const shortCommand = (command: string): string =>
  bareCommand(command.trim())
    .split(/&&|\|\||[;|\n]/)[0]
    .trim()
    .split(/\s+/)
    .slice(0, MAX_COMMAND_WORDS)
    .map((word) => (word.includes('/') ? basename(word) : word))
    .join(' ');

function commandLine(tool: ToolView): string {
  const said = inputOf(tool, 'description');
  if (said) {
    return lineOf(said);
  }
  const command = shortCommand(tool.command ?? tool.title.replaceAll('`', ''));

  return command ? lineOf(`Running ${command}`) : COMMAND;
}

function fileLine(doing: string, tool: ToolView, otherwise: string): string {
  const path = tool.diffs[0]?.path ?? tool.paths?.[0] ?? inputOf(tool, 'file_path', 'filePath', 'path');

  return path ? lineOf(`${doing} ${basename(path)}`) : otherwise;
}

function searchLine(tool: ToolView): string {
  const wanted = inputOf(tool, 'pattern', 'query');

  return wanted ? lineOf(`Searching for ${wanted}`) : 'Searching…';
}

function fetchLine(tool: ToolView): string {
  const url = inputOf(tool, 'url');
  const query = inputOf(tool, 'query');
  if (query) {
    return lineOf(`Searching the web for ${query}`);
  }

  return url && URL.canParse(url) ? lineOf(`Reading ${new URL(url).host}`) : 'Fetching…';
}

const ACTIVITY: Record<string, (tool: ToolView) => string> = {
  edit: (tool) => fileLine('Editing', tool, 'Editing files…'),
  delete: (tool) => fileLine('Removing', tool, 'Removing files…'),
  move: (tool) => fileLine('Moving', tool, 'Moving files…'),
  read: (tool) => fileLine('Reading', tool, 'Reading files…'),
  search: searchLine,
  execute: commandLine,
  fetch: fetchLine,
  think: () => THINKING,
  compact: () => 'Compacting conversation…'
};

function namedTool({ title }: ToolView): string {
  const [, server, name] = title.match(MCP_TITLE) ?? [];
  if (server) {
    return lineOf(`Using ${server.replaceAll('_', ' ')}: ${name.replaceAll(/[_-]/g, ' ')}`);
  }

  return title ? lineOf(`Using ${title}`) : REVIEWING;
}

function toolLine(tool: ToolView): string {
  if (tool.subagent) {
    return lineOf(`Helper: ${tool.subagent}`);
  }
  const doing = doingOf(tool.title);
  if (doing) {
    return lineOf(doing);
  }

  return (ACTIVITY[tool.kind] ?? namedTool)(tool);
}

function betweenTools(turn: Item[]): string {
  const last = turn.at(-1);
  if (last?.kind === ItemKind.Agent) {
    return ANSWERING;
  }
  if (last?.kind === ItemKind.Thought) {
    const title = [...last.text.matchAll(THOUGHT_TITLE)].at(-1)?.[1];

    return title ? lineOf(title) : THINKING;
  }
  const plan = turn.findLast((item) => item.kind === ItemKind.Plan);
  const step = plan?.kind === ItemKind.Plan ? plan.entries.find((entry) => entry.status === PLAN_NOW) : undefined;
  if (step) {
    return lineOf(step.content);
  }

  return last ? REVIEWING : STARTING;
}

export const activityOf = (items: Item[]): string => {
  const turn = items.slice(items.findLastIndex((item) => item.kind === ItemKind.User) + 1);
  const asking = turn.findLast((item) => item.kind === ItemKind.Permission && item.answer === undefined);
  if (asking?.kind === ItemKind.Permission) {
    return ASKING;
  }
  const running = turn.findLast((item) => item.kind === ItemKind.Tool && (item.tool.status === ToolStatus.Pending || item.tool.status === ToolStatus.Running));

  return running?.kind === ItemKind.Tool ? toolLine(running.tool) : betweenTools(turn);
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

export const connectsAt = (items: Item[]): Map<number, ConnectAction[][]> => sharedConnectsAt<ConnectAction>(items);
