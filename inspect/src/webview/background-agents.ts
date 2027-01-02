import type { ChatRow } from '../messages';
import { RunStatus, type RunView } from '../host/agent-runs/run-view';
import type { RoutineRow } from '../host/routines/rows';
import type { CommandView, SubagentView } from '../host/ai/subagents';

export enum BackgroundKind {
  Subagent = 'subagent',
  Command = 'command',
  Run = 'run',
  Delegate = 'delegate',
  Routine = 'routine',
  Team = 'team'
}

export type BackgroundItem = { id: string; kind: BackgroundKind; title: string; parent: string; chat: string | null; owner: string | null; startedAt: number; status: string; ref: string };

export type Sources = { subagents: SubagentView[]; commands: CommandView[]; runs: RunView[]; routines: RoutineRow[]; chats: ChatRow[]; activeChat: string | null; names: Record<string, string> };

type Candidate = Omit<BackgroundItem, 'startedAt'> & { startedAt?: number };

const WORKING = 'Working';
const WORKTREE = 'In a worktree';
const UNTITLED = 'Chat';

const firstLine = (text: string): string => text.split('\n')[0].trim();

const titleOf = (chats: ChatRow[], id: string | null): string => firstLine(chats.find((one) => one.id === id)?.title ?? UNTITLED);

const delegatedIds = (chats: ChatRow[]): Set<string | null> => new Set(chats.filter((one) => one.parent).map((one) => one.id));

const COLLECTORS: Record<BackgroundKind, (sources: Sources) => Candidate[]> = {
  [BackgroundKind.Subagent]: ({ subagents, chats }) =>
    subagents.map((one) => ({ id: `${BackgroundKind.Subagent}:${one.chat}:${one.id}`, kind: BackgroundKind.Subagent, title: one.name, parent: titleOf(chats, one.chat), chat: one.chat, owner: one.chat, startedAt: one.startedAt, status: one.status, ref: one.id })),

  [BackgroundKind.Command]: ({ commands, chats }) =>
    commands.map((one) => ({ id: `${BackgroundKind.Command}:${one.chat}:${one.id}`, kind: BackgroundKind.Command, title: one.title, parent: titleOf(chats, one.chat), chat: one.chat, owner: one.chat, startedAt: one.startedAt, status: firstLine(one.command), ref: one.id })),

  [BackgroundKind.Run]: ({ runs, chats, names }) =>
    runs
      .filter((one) => one.status === RunStatus.Working && !delegatedIds(chats).has(one.chat))
      .map((one) => ({ id: `${BackgroundKind.Run}:${one.id}`, kind: BackgroundKind.Run, title: firstLine(one.prompt), parent: one.chat ? titleOf(chats, one.chat) : (names[one.agent] ?? one.agent), chat: one.chat, owner: one.chat, status: one.summary || WORKTREE, ref: one.id })),

  [BackgroundKind.Delegate]: ({ chats }) =>
    chats
      .filter((one) => one.running && one.parent)
      .map((one) => ({ id: `${BackgroundKind.Delegate}:${one.id}`, kind: BackgroundKind.Delegate, title: one.title, parent: titleOf(chats, one.parent!), chat: one.id, owner: one.parent!, status: one.last || WORKING, ref: one.id })),

  [BackgroundKind.Routine]: ({ routines }) =>
    routines.filter((one) => one.running).map((one) => ({ id: `${BackgroundKind.Routine}:${one.id}`, kind: BackgroundKind.Routine, title: one.name, parent: one.agent, chat: null, owner: null, status: one.trigger, ref: one.id })),

  [BackgroundKind.Team]: ({ chats, runs, activeChat, names }) => {
    const inRun = new Set(runs.filter((one) => one.status === RunStatus.Working).map((one) => one.chat));

    return chats
      .filter((one) => one.running && one.slug !== null && one.id !== activeChat && !inRun.has(one.id))
      .map((one) => ({ id: `${BackgroundKind.Team}:${one.id}`, kind: BackgroundKind.Team, title: one.title, parent: names[one.slug!] ?? one.slug!, chat: one.id, owner: null, status: one.last || WORKING, ref: one.id }));
  }
};

export const ownedBy = (items: BackgroundItem[], chat: string | null): BackgroundItem[] => items.filter((one) => one.owner !== null && one.owner === chat);

const SECOND_MS = 1000;
const MINUTE_S = 60;
const HOUR_S = 3600;

const two = (n: number): string => String(n).padStart(2, '0');

export function elapsedText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / SECOND_MS));
  if (total >= HOUR_S) {
    return `${Math.floor(total / HOUR_S)}h ${two(Math.floor((total % HOUR_S) / MINUTE_S))}m`;
  }

  return total >= MINUTE_S ? `${Math.floor(total / MINUTE_S)}m ${two(total % MINUTE_S)}s` : `${total}s`;
}

export function backgroundWatch(now: () => number) {
  let seen = new Map<string, number>();

  return {
    update(sources: Sources): BackgroundItem[] {
      const found = Object.values(COLLECTORS).flatMap((collect) => collect(sources));
      const stamped = new Map(found.map((one) => [one.id, one.startedAt ?? seen.get(one.id) ?? now()]));
      seen = stamped;

      return found.map((one) => ({ ...one, startedAt: stamped.get(one.id)! })).sort((a, b) => a.startedAt - b.startedAt);
    }
  };
}
