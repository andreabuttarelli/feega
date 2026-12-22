import { EventKind, ItemKind, type Item, type ThreadEvent } from '../transport/types';

const grown = (items: Item[], text: string): Item[] => {
  const last = items.at(-1);
  if (last?.kind === ItemKind.Agent) {
    return [...items.slice(0, -1), { kind: ItemKind.Agent, text: last.text + text }];
  }

  return [...items, { kind: ItemKind.Agent, text }];
};

const withTool = (items: Item[], item: Extract<Item, { kind: ItemKind.Tool }>): Item[] => {
  const at = items.findIndex((i) => i.kind === ItemKind.Tool && i.tool.id === item.tool.id);
  if (at === -1) {
    return [...items, item];
  }

  return items.map((i, index) => (index === at ? item : i));
};

export function withFirst(history: Item[], first: string | null): Item[] {
  if (first === null || history.some((item) => item.kind === ItemKind.User && item.text === first)) {
    return history;
  }

  return [{ kind: ItemKind.User, text: first }, ...history];
}

export function applyEvent(items: Item[], event: ThreadEvent): Item[] {
  switch (event.kind) {
    case EventKind.Said:
      return [...items, { kind: ItemKind.User, text: event.text }];
    case EventKind.Delta:
      return grown(items, event.text);
    case EventKind.Tool:
      return withTool(items, { kind: ItemKind.Tool, tool: event.tool });
    case EventKind.Preview:
      return [...items, { kind: ItemKind.Preview, preview: event.preview }];
    case EventKind.Proposal:
      return [...items, { kind: ItemKind.Proposal, proposal: event.proposal }];
    case EventKind.Permission:
      return [...items, { kind: ItemKind.Permission, id: event.id, title: event.title, options: event.options, diffs: event.diffs }];
    case EventKind.Answered:
      return items.filter((item) => !(item.kind === ItemKind.Permission && item.id === event.id));
    case EventKind.Failed:
      return [...items, { kind: ItemKind.Error, text: event.text }];
    case EventKind.Notice:
      return [...items, { kind: ItemKind.Note, text: event.text }];
    case EventKind.Working:
    case EventKind.Queue:
    case EventKind.Finished:
      return items;
  }
}
