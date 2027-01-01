import { ItemKind, type Item, type Queued } from '../transport/types';

export const NEXT_STEP = 'Sending at next step…';
export const WAITING = 'Waiting for your agent…';

const JOIN = '\n\n';

export type QueueRow = { id: string; text: string; when: string; locked?: boolean };

export const rowsOf = (queue: Queued[]): QueueRow[] => queue.map((row) => ({ id: row.id, text: row.text, when: row.atNextStep ? NEXT_STEP : WAITING }));

export const left = (before: Queued[], after: Queued[], removed: Set<string>): Queued[] => {
  const kept = new Set(after.map((row) => row.id));

  return before.filter((row) => !kept.has(row.id) && !removed.has(row.id));
};

export const withSent = (items: Item[], sent: Queued[]): Item[] => (sent.length === 0 ? items : [...items, { kind: ItemKind.User, text: sent.map((row) => row.text).join(JOIN) }]);
