import type { Pasted } from './keys';
import type { Var } from './vars';

export enum Standing {
  Set = 'set',
  Missing = 'missing'
}

export enum Change {
  Replace = 'replace',
  Remove = 'remove',
  Add = 'add'
}

export type ManageRow = { name: string; standing: Standing; secret: boolean };

export type Edit = { kind: Change.Replace | Change.Add; name: string; value: string } | { kind: Change.Remove; name: string };

export type Plan = { puts: Var[]; removes: string[]; restarts: boolean };

export type Dropped = { name: string; replaces: boolean };

const SECRET_NAME = /SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|^DATABASE_URL$/;

const rowOf = (name: string, standing: Standing): ManageRow => ({ name, standing, secret: SECRET_NAME.test(name) });

export function manageRowsOf({ stored, needed }: { stored: string[]; needed: string[] }): ManageRow[] {
  const have = new Set(stored);
  const lacking = needed.filter((name) => !have.has(name));

  return [...stored.map((name) => rowOf(name, Standing.Set)), ...lacking.map((name) => rowOf(name, Standing.Missing))];
}

export const statusLine = (missing: number): string => (missing === 0 ? 'all set' : `${missing} missing`);

export function planOf({ stored, changes }: { stored: string[]; changes: Edit[] }): Plan {
  const last = new Map<string, Edit>();
  changes.forEach((change) => last.set(change.name, change));

  const puts: Var[] = [];
  const removes: string[] = [];
  for (const change of last.values()) {
    if (change.kind === Change.Remove) {
      if (stored.includes(change.name)) {
        removes.push(change.name);
      }
      continue;
    }
    if (change.value.trim() !== '') {
      puts.push({ key: change.name, value: change.value.trim() });
    }
  }

  return { puts, removes, restarts: puts.length + removes.length > 0 };
}

export const droppedOf = (found: Pasted[], stored: string[]): Dropped[] => found.filter((row) => row.include).map((row) => ({ name: row.name, replaces: stored.includes(row.name) }));

export const replaceLine = (count: number): string => (count === 0 ? 'It will not change anything.' : `It will replace ${count} ${count === 1 ? 'key' : 'keys'} you already have.`);
