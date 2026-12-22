import type { Subagent, Thread } from '../transport/types';

export enum Kind {
  Subagent = 'subagent',
  Delegate = 'delegate'
}

export type Background = { id: string; kind: Kind; title: string; status: string; startedAt: number | null; chat: string | null; stoppable: boolean };

const NOUN: Record<Kind, string> = { [Kind.Subagent]: 'subagent', [Kind.Delegate]: 'agent' };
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

export function lineOf(items: Background[]): string {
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
