import type { Subagent, Thread } from '../transport/types';
import { RunStatus, whereOf, worktreeName, type Run } from './runs';

export enum Kind {
  Subagent = 'subagent',
  Delegate = 'delegate',
  Team = 'team',
  Run = 'run'
}

export enum Stop {
  None = 'none',
  Chat = 'chat',
  Run = 'run'
}

export type Background = { id: string; kind: Kind; title: string; status: string; startedAt: number | null; chat: string | null; stoppable: boolean };

export type Working = Background & { agent: string; place: string; stop: Stop; ref: string; run: string | null };

const NOUN: Record<Kind, string> = { [Kind.Subagent]: 'subagent', [Kind.Delegate]: 'agent', [Kind.Team]: 'agent', [Kind.Run]: 'agent' };
const GENERIC = 'agent';
const WORKING = 'Working';
const SECOND_MS = 1000;
const MINUTE_S = 60;
const HOUR_S = 3600;

export function backgroundOf(chat: string, subagents: Subagent[], threads: Thread[]): Background[] {
  const inside = subagents
    .filter((one) => one.chat === chat)
    .map((one) => ({ id: `${Kind.Subagent}:${one.id}`, kind: Kind.Subagent, title: one.name, status: one.status, startedAt: one.startedAt, chat: null, stoppable: false }));

  const delegated = threads
    .filter((one) => one.running && one.parent === chat)
    .map((one) => ({ id: `${Kind.Delegate}:${one.id}`, kind: Kind.Delegate, title: one.title, status: one.last || WORKING, startedAt: null, chat: one.id, stoppable: true }));

  return [...inside, ...delegated];
}

export function lineOf(items: { kind: Kind }[]): string {
  const nouns = new Set(items.map((item) => NOUN[item.kind]));
  const noun = nouns.size === 1 ? [...nouns][0] : GENERIC;

  return `${items.length} ${noun}${items.length === 1 ? '' : 's'} working`;
}

const two = (n: number): string => String(n).padStart(2, '0');

export function elapsedOf(startedAt: number | null, now: number): string {
  if (startedAt === null) {
    return '';
  }

  const seconds = Math.max(0, Math.floor((now - startedAt) / SECOND_MS));
  const hours = Math.floor(seconds / HOUR_S);
  const rest = seconds % HOUR_S;
  const clock = `${two(Math.floor(rest / MINUTE_S))}:${two(rest % MINUTE_S)}`;

  return hours > 0 ? `${hours}:${clock}` : clock;
}

const WORKTREE = 'In a worktree';
const SUBAGENT_LABEL = 'Subagent';

const firstLine = (text: string): string => text.split('\n')[0].trim();

export type Sources = { subagents: Subagent[]; threads: Thread[]; runs: Run[]; nameOf: (thread: Thread) => string; active: string | null };

const placeOf = (chat: string, runs: Run[]): string => {
  const where = whereOf(chat, runs);

  return where.branch ? `${where.label} · ${where.branch}` : where.label;
};

export function workAcross({ subagents, threads, runs, nameOf, active }: Sources): Working[] {
  const delegated = threads.filter((one) => one.running && one.parent);
  const delegatedIds = new Set(delegated.map((one) => one.id));
  const working = runs.filter((one) => one.status === RunStatus.Working && !delegatedIds.has(one.chat ?? '') && (one.chat === null || one.chat !== active));
  const inRun = new Set(working.map((one) => one.chat));

  const inside = subagents.map((one): Working => ({ id: `${Kind.Subagent}:${one.chat}:${one.id}`, kind: Kind.Subagent, title: one.name, status: one.status, startedAt: one.startedAt, chat: one.chat, stoppable: false, agent: SUBAGENT_LABEL, place: placeOf(one.chat, runs), stop: Stop.None, ref: one.id, run: null }));

  const delegates = delegated.map((one): Working => ({ id: `${Kind.Delegate}:${one.id}`, kind: Kind.Delegate, title: firstLine(one.title), status: one.last || WORKING, startedAt: null, chat: one.id, stoppable: true, agent: nameOf(one), place: placeOf(one.id, runs), stop: Stop.Chat, ref: one.id, run: null }));

  const alone = working.map((one): Working => ({ id: `${Kind.Run}:${one.id}`, kind: Kind.Run, title: firstLine(one.prompt), status: one.summary || WORKTREE, startedAt: null, chat: one.chat, stoppable: true, agent: one.agent, place: `${worktreeName(one.id)} · ${one.branch}`, stop: Stop.Run, ref: one.id, run: one.id }));

  const team = threads
    .filter((one) => one.running && one.slug && !one.parent && one.id !== active && !inRun.has(one.id))
    .map((one): Working => ({ id: `${Kind.Team}:${one.id}`, kind: Kind.Team, title: firstLine(one.title), status: one.last || WORKING, startedAt: null, chat: one.id, stoppable: true, agent: nameOf(one), place: placeOf(one.id, runs), stop: Stop.Chat, ref: one.id, run: null }));

  return [...inside, ...delegates, ...alone, ...team];
}

export function startedAt(items: Working[], seen: Map<string, number>, now: number): Working[] {
  items.forEach((one) => seen.has(one.id) || seen.set(one.id, now));

  return items.map((one) => ({ ...one, startedAt: one.startedAt ?? seen.get(one.id)! }));
}

export type StopAsk = { title: string; body: string; action: string };

const STOP_ASK: Record<Exclude<Stop, Stop.None>, (item: Working) => StopAsk> = {
  [Stop.Chat]: (item) => ({ title: `Stop ${item.agent}?`, body: 'It stops where it is. Its chat and what it already changed stay.', action: 'Stop' }),
  [Stop.Run]: (item) => ({ title: `Stop ${item.agent} and discard its work?`, body: 'It stops, and its worktree with all its changes is deleted. Your project is not touched.', action: 'Stop and discard' })
};

export const askToStop = (item: Working): StopAsk | null => (item.stop === Stop.None ? null : STOP_ASK[item.stop](item));
