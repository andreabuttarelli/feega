import { DEFAULT_FEEGO, type FeegoLook } from './feego';
import { identitiesOf, type Identity } from './identity';

export type NamedChat = { id: string; parent?: string | null; title: string; createdAt?: number; face?: FeegoLook; name?: string; named?: boolean };

const seatsOf = (chats: NamedChat[]) => chats.filter((one) => !one.parent).map((one) => ({ ...one, createdAt: one.createdAt ?? 0 }));

export const identityOf = (chats: NamedChat[], id: string, project: FeegoLook): Identity | undefined => identitiesOf(seatsOf(chats), project).get(id);

export function nameOf(chats: NamedChat[], id: string): string {
  const row = chats.find((one) => one.id === id);
  if (row?.named) {
    return row.title;
  }

  return identityOf(chats, id, DEFAULT_FEEGO)?.name ?? row?.title ?? '';
}
