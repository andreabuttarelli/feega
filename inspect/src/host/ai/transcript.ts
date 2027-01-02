import type { FeegoLook } from '../../../../packages/faces/src';
import { MessageOrigin, type Sender, type TaskCard } from '../../messages';
import { AgentEventKind, INTERRUPTED_LINE, ToolStatus, type AgentEvent, type ImageRef, type OptionView, type PlanEntryView, type ToolView } from './agent-session';

export enum ItemKind {
  User = 'user',
  Agent = 'agent',
  Thought = 'thought',
  Tool = 'tool',
  Plan = 'plan',
  Permission = 'permission',
  Error = 'error',
  Note = 'note',
  Peer = 'peer'
}

export enum PeerKind {
  Message = 'message',
  Reply = 'reply'
}

export type ConnectAction = { label: string; toolkit: string };

export type PeerFrom = { slug: string; name: string; provider: string; chat?: string; launched?: string; face?: FeegoLook; address?: string };

export type Pause = { until: number | null; known: boolean; tries: number };

export type Item =
  | { kind: ItemKind.User; text: string; context: string | null; images?: ImageRef[]; origin?: MessageOrigin; task?: TaskCard; connect?: ConnectAction[]; setup?: true; imported?: true; takeBack?: string; mids?: string[]; local?: true }
  | { kind: ItemKind.Agent; text: string; imported?: true }
  | { kind: ItemKind.Thought; text: string }
  | { kind: ItemKind.Tool; tool: ToolView; imported?: true }
  | { kind: ItemKind.Plan; entries: PlanEntryView[] }
  | { kind: ItemKind.Permission; id: string; tool: ToolView; options: OptionView[]; reason?: string; answer?: string }
  | { kind: ItemKind.Error; text: string; local?: true; pause?: Pause }
  | { kind: ItemKind.Note; text: string; cutOff?: true }
  | { kind: ItemKind.Peer; from: PeerFrom; peer: PeerKind; text: string };

export const CANCELLED = 'cancelled';
export const STOPPED = 'Stopped';

const grown = (items: Item[], kind: ItemKind.Agent | ItemKind.Thought, text: string): Item[] => {
  const last = items.at(-1);
  return last?.kind === kind ? [...items.slice(0, -1), { kind, text: last.text + text }] : [...items, { kind, text }];
};

const replaced = (items: Item[], same: (item: Item) => boolean, next: Item): Item[] => (items.some(same) ? items.map((item) => (same(item) ? next : item)) : [...items, next]);

export const said = (items: Item[], text: string, context: string | null, images: ImageRef[] = [], by?: Sender): Item[] => [...items, { kind: ItemKind.User, text, context, images, ...by }];

export const isWritten = (item: Item): boolean => item.kind === ItemKind.User && item.origin !== MessageOrigin.Feega && !item.setup && !item.imported;

export const peerSaid = (items: Item[], from: PeerFrom, peer: PeerKind, text: string): Item[] => [...items, { kind: ItemKind.Peer, from, peer, text }];

const RAW_ERROR = /\s*\bAPI Error: [\s\S]*$/;

function withoutRaw(items: Item[]): Item[] {
  const last = items.at(-1);
  if (last?.kind !== ItemKind.Agent) {
    return items;
  }
  const text = last.text.replace(RAW_ERROR, '');

  return text === '' ? items.slice(0, -1) : [...items.slice(0, -1), { ...last, text }];
}

export const heard = (items: Item[], event: AgentEvent): Item[] => {
  switch (event.kind) {
    case AgentEventKind.Text:
      return grown(items, ItemKind.Agent, event.text);
    case AgentEventKind.Thought:
      return grown(items, ItemKind.Thought, event.text);
    case AgentEventKind.Tool:
      return replaced(items, (i) => i.kind === ItemKind.Tool && i.tool.id === event.tool.id, { kind: ItemKind.Tool, tool: event.tool });
    case AgentEventKind.Plan:
      return replaced(items, (i) => i.kind === ItemKind.Plan, { kind: ItemKind.Plan, entries: event.entries });
    case AgentEventKind.Permission:
      return [...items.filter((i) => !(i.kind === ItemKind.Tool && i.tool.id === event.tool.id)), { kind: ItemKind.Permission, id: event.id, tool: event.tool, options: event.options, ...(event.reason && { reason: event.reason }) }];
    case AgentEventKind.Modes:
    case AgentEventKind.Config:
    case AgentEventKind.Usage:
    case AgentEventKind.Task:
      return items;
    case AgentEventKind.Notice:
      return [...items, { kind: ItemKind.Note, text: event.text }];
    case AgentEventKind.Failed: {
      const last = items.at(-1);
      if (last?.kind === ItemKind.Error && last.text === event.reason) {
        return items;
      }

      return [...(event.covers ? withoutRaw(items) : items), { kind: ItemKind.Error, text: event.reason }];
    }
    case AgentEventKind.Done:
      return event.reason === CANCELLED ? [...items.filter((item) => item.kind !== ItemKind.Permission || item.answer !== undefined), { kind: ItemKind.Note, text: STOPPED }] : items;
  }
};

export const answered = (items: Item[], id: string, _answer: string): Item[] => items.filter((item) => !(item.kind === ItemKind.Permission && item.id === id));

const SUPERVISOR_LOST = /^the agent supervisor (stopped|did not start)$/;

const lostSupervisor = (item: Item | undefined): boolean => item?.kind === ItemKind.Error && SUPERVISOR_LOST.test(item.text);

const midTurn = (item: Item | undefined): boolean => {
  switch (item?.kind) {
    case ItemKind.User:
    case ItemKind.Peer:
    case ItemKind.Thought:
    case ItemKind.Plan:
    case ItemKind.Permission:
      return true;
    case ItemKind.Tool:
      return item.tool.status === ToolStatus.Pending || item.tool.status === ToolStatus.Running;
    default:
      return false;
  }
};

export const reopened = (items: Item[]): Item[] => {
  const kept: Item[] = [];

  items.forEach((item, at) => {
    if (!lostSupervisor(item)) {
      kept.push(item);
      return;
    }

    const lastOne = items.slice(at).every(lostSupervisor);
    if (lastOne && midTurn(kept.at(-1))) {
      kept.push({ kind: ItemKind.Error, text: INTERRUPTED_LINE });
    }
  });

  return kept;
};

const isCutOff = (item: Item | undefined): boolean => (item?.kind === ItemKind.Note && item.cutOff === true) || (item?.kind === ItemKind.Error && item.text === INTERRUPTED_LINE);

export function cutOffAsk(items: Item[]): Extract<Item, { kind: ItemKind.User }> | null {
  if (!isCutOff(items.at(-1))) {
    return null;
  }
  const asked = items.findLast((item) => item.kind === ItemKind.User || item.kind === ItemKind.Peer);

  return asked?.kind === ItemKind.User ? asked : null;
}
