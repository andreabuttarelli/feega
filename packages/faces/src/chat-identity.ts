import { lookForChat, type FeegoLook } from './feego';
import { identitiesOf, type Identity } from './identity';

export type NamedChat = { id: string; parent?: string | null; title: string; createdAt?: number; face?: FeegoLook; name?: string; named?: boolean };

const seatsOf = (chats: NamedChat[]) => chats.filter((one) => !one.parent).map((one) => ({ ...one, title: one.title ?? '', createdAt: one.createdAt ?? 0 }));

const rowIdentity = (row: NamedChat, found: Identity | undefined): Identity => ({
  face: row.face ?? found?.face ?? lookForChat(row.id),
  name: row.name ?? found?.name ?? row.title ?? ''
});

export function identityOf(chats: NamedChat[], id: string): Identity | undefined {
  const row = chats.find((one) => one.id === id);
  if (!row) {
    return undefined;
  }
  if (row.name && row.face) {
    return { face: row.face, name: row.name };
  }

  return rowIdentity(row, identitiesOf(seatsOf(chats)).get(id));
}

export function nameOf(chats: NamedChat[], id: string): string {
  const row = chats.find((one) => one.id === id);
  if (row?.named) {
    return row.title;
  }
  if (row?.name) {
    return row.name;
  }

  return identityOf(chats, id)?.name ?? row?.title ?? '';
}

export function identitiesFor(chats: NamedChat[]): Map<string, Identity> {
  const found = identitiesOf(seatsOf(chats));

  return new Map(chats.map((row): [string, Identity] => [row.id, rowIdentity(row, found.get(row.id))]));
}

export function stampIdentities(rows: NamedChat[]): boolean {
  const found = identitiesFor(rows);
  let changed = false;
  for (const row of rows) {
    const one = found.get(row.id)!;
    if (row.face !== one.face) {
      row.face = one.face;
      changed = true;
    }
    if (row.name !== one.name) {
      row.name = one.name;
      changed = true;
    }
  }

  return changed;
}
