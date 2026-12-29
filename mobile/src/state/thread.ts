import { stillLocal } from '../../../packages/chat-mirror/src';
import { EventKind, ItemKind, type Item, type PlanEntry, type ThreadEvent } from '../transport/types';

const grown = (items: Item[], kind: ItemKind.Agent | ItemKind.Thought, text: string): Item[] => {
  const last = items.at(-1);
  if (last?.kind === kind) {
    return [...items.slice(0, -1), { kind, text: last.text + text }];
  }

  return [...items, { kind, text }];
};

const withPlan = (items: Item[], entries: PlanEntry[]): Item[] => {
  const next: Item = { kind: ItemKind.Plan, entries };

  return items.some((item) => item.kind === ItemKind.Plan) ? items.map((item) => (item.kind === ItemKind.Plan ? next : item)) : [...items, next];
};

const withoutLastError = (items: Item[]): Item[] => {
  const at = items.findLastIndex((item) => item.kind === ItemKind.Error);

  return at === -1 ? items : items.filter((_, index) => index !== at);
};

const withTool = (items: Item[], item: Extract<Item, { kind: ItemKind.Tool }>): Item[] => {
  const at = items.findIndex((i) => i.kind === ItemKind.Tool && i.tool.id === item.tool.id);
  if (at === -1) {
    return [...items, item];
  }

  return items.map((i, index) => (index === at ? item : i));
};

export function withoutLastSaid(items: Item[], text: string): Item[] {
  const at = items.findLastIndex((item) => item.kind === ItemKind.User && item.text === text);

  return at === -1 ? items : items.filter((_, index) => index !== at);
}

export function withFirst(history: Item[], first: string | null, mid?: string): Item[] {
  if (first === null || history.some((item) => item.kind === ItemKind.User && item.text === first)) {
    return history;
  }

  return [{ kind: ItemKind.User, text: first, ...(mid && { mids: [mid], local: true as const }) }, ...history];
}

export function applyEvent(items: Item[], event: ThreadEvent): Item[] {
  switch (event.kind) {
    case EventKind.Mirrored:
      return [...event.items, ...stillLocal(items, event.items)];
    case EventKind.Held:
    case EventKind.TakenBack:
      return items;
    case EventKind.Said:
      return [...items, { kind: ItemKind.User, text: event.text, context: event.context ?? null, ...(event.images?.length && { images: event.images }), ...(event.mid && { mids: [event.mid], local: true as const }) }];
    case EventKind.Delta:
      return grown(items, ItemKind.Agent, event.text);
    case EventKind.Thinking:
      return grown(items, ItemKind.Thought, event.text);
    case EventKind.Planned:
      return withPlan(items, event.entries);
    case EventKind.Retried:
      return withoutLastError(items);
    case EventKind.Tool:
      return withTool(items, { kind: ItemKind.Tool, tool: event.tool });
    case EventKind.Preview:
      return [...items, { kind: ItemKind.Preview, preview: event.preview }];
    case EventKind.Permission:
      return [...items, { kind: ItemKind.Permission, id: event.id, title: event.title, options: event.options, diffs: event.diffs, ...(event.reason && { reason: event.reason }) }];
    case EventKind.Answered:
      return items.filter((item) => !(item.kind === ItemKind.Permission && item.id === event.id));
    case EventKind.Failed:
      return [...items, { kind: ItemKind.Error, text: event.text, ...(event.local && { local: true as const }) }];
    case EventKind.Refused:
      return [...items, { kind: ItemKind.Error, text: event.text }];
    case EventKind.Unsent:
      return [...items, { kind: ItemKind.Error, text: event.text, unsent: true }];
    case EventKind.Notice:
      return [...items, { kind: ItemKind.Note, text: event.text }];
    case EventKind.Working:
    case EventKind.Queue:
    case EventKind.Finished:
      return items;
  }
}
