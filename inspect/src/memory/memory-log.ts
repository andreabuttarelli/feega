import { OpKind, noteKey } from './memory-ops';

export const LOG_FILE = '.feega/memory-log.jsonl';

export enum Scope {
  Shared = 'shared',
  Agent = 'agent'
}

export enum By {
  Agent = 'agent',
  User = 'user'
}

export enum Status {
  Applied = 'applied',
  Pending = 'pending',
  Approved = 'approved',
  Rejected = 'rejected',
  Refused = 'refused'
}

export type Change = { type: 'change'; id: string; at: number; scope: Scope; agent: string | null; chat: string | null; by: By; op: OpKind; text: string | null; match: string | null; status: Status; taint: string | null; wrote: string | null; removed: string | null; note: string | null };

export type Decision = { type: 'decision'; id: string; at: number; status: Status.Approved | Status.Rejected; wrote: string | null; removed: string | null; note: string | null };

export type Entry = Change | Decision;

export const lineOf = (entry: Entry): string => `${JSON.stringify(entry)}\n`;

const isEntry = (value: unknown): value is Entry => {
  const entry = value as Partial<Entry> | null;

  return (entry?.type === 'change' || entry?.type === 'decision') && typeof entry.id === 'string';
};

export function parseLog(text: string): Entry[] {
  return text.split('\n').flatMap((line) => {
    try {
      const value: unknown = JSON.parse(line);

      return isEntry(value) ? [value] : [];
    } catch {
      return [];
    }
  });
}

const decisionOf = (entries: Entry[], id: string): Decision | undefined => entries.find((entry): entry is Decision => entry.type === 'decision' && entry.id === id);

export const pendingOf = (entries: Entry[]): Change[] => entries.filter((entry): entry is Change => entry.type === 'change' && entry.status === Status.Pending && !decisionOf(entries, entry.id));

const inPlace = (change: Change, scope: Scope, agent: string | null): boolean => change.scope === scope && (scope === Scope.Shared || change.agent === agent);

export function ownedBy(entries: Entry[], scope: Scope, agent: string | null): Set<string> {
  const owned = new Set<string>();
  for (const entry of entries) {
    const change = entry.type === 'change' ? entry : entries.find((each): each is Change => each.type === 'change' && each.id === entry.id);
    if (!change || change.by !== By.Agent || !inPlace(change, scope, agent)) {
      continue;
    }
    const settled = entry.type === 'change' ? entry.status === Status.Applied : entry.status === Status.Approved;
    if (!settled) {
      continue;
    }
    if (entry.removed) {
      owned.delete(noteKey(entry.removed));
    }
    if (entry.wrote) {
      owned.add(noteKey(entry.wrote));
    }
  }

  return owned;
}
