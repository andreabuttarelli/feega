import { DEFAULT_FEEGO, identitiesOf, type FeegoLook, type Identity } from '../../../packages/faces/src';
import type { ChatRow } from '../messages';

const seatsOf = (chats: ChatRow[]) => chats.filter((one) => !one.parent).map((one) => ({ ...one, createdAt: one.createdAt ?? 0 }));

export const identityOf = (chats: ChatRow[], id: string, project: FeegoLook): Identity | undefined => identitiesOf(seatsOf(chats), project).get(id);

export const faceOfChat = (chats: ChatRow[], id: string, project: FeegoLook): FeegoLook => identityOf(chats, id, project)?.face ?? project;

export function nameOf(chats: ChatRow[], id: string): string {
  const row = chats.find((one) => one.id === id);
  if (row?.named) {
    return row.title;
  }

  return identityOf(chats, id, DEFAULT_FEEGO)?.name ?? row?.title ?? '';
}
