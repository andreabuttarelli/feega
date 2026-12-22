import { ItemKind, type Diff, type Item } from '../transport/types';
import { changesAt } from './changes';

export enum ChatDetail {
  Conversation = 'conversation',
  Steps = 'steps',
  Full = 'full'
}

export enum ToolRows {
  Hidden,
  Row,
  Full
}

type Rules = { label: string; tools: ToolRows; thoughts: boolean; plans: boolean; peerOpen: boolean; changes: boolean };

export const DETAIL_RULES: Record<ChatDetail, Rules> = {
  [ChatDetail.Conversation]: { label: 'Conversation', tools: ToolRows.Hidden, thoughts: false, plans: false, peerOpen: false, changes: true },
  [ChatDetail.Steps]: { label: 'Steps', tools: ToolRows.Row, thoughts: false, plans: true, peerOpen: false, changes: false },
  [ChatDetail.Full]: { label: 'Full', tools: ToolRows.Full, thoughts: true, plans: true, peerOpen: true, changes: false }
};

export const DETAIL_DEFAULT = ChatDetail.Conversation;

export const detailOf = (value: unknown): ChatDetail => Object.values(ChatDetail).find((level) => level === value) ?? DETAIL_DEFAULT;

export type Row = { key: string; item: Item; changes: Diff[] | null };

const VISIBLE: Partial<Record<ItemKind, (rules: Rules) => boolean>> = {
  [ItemKind.Tool]: (rules) => rules.tools !== ToolRows.Hidden,
  [ItemKind.Thought]: (rules) => rules.thoughts,
  [ItemKind.Plan]: (rules) => rules.plans
};

const isVisible = (item: Item, rules: Rules): boolean => VISIBLE[item.kind]?.(rules) ?? true;

export function shown(items: Item[], level: ChatDetail): Row[] {
  const rules = DETAIL_RULES[level];
  const turns = rules.changes ? changesAt(items) : new Map<number, Diff[]>();
  const carrier = new Map<number, Diff[]>();

  turns.forEach((diffs, end) => {
    const at = items.findLastIndex((item, index) => index <= end && isVisible(item, rules));
    at === -1 || carrier.set(at, diffs);
  });

  return items.flatMap((item, at) => (isVisible(item, rules) ? [{ key: String(at), item, changes: carrier.get(at) ?? null }] : []));
}
