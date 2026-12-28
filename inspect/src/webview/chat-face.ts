import { bornFace, lookForChat, type FeegoLook } from '../../../packages/faces/src';
import type { ChatRow } from '../messages';

export function faceOfChat(chats: ChatRow[], id: string, project: FeegoLook): FeegoLook {
  const row = chats.find((one) => one.id === id);
  if (row?.face) {
    return row.face;
  }

  const started = chats.filter((one) => !one.parent && one.title);
  if (!row?.title) {
    return bornFace(project, started.length);
  }

  const first = [...started].sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))[0];

  return first?.id === id ? project : lookForChat(id);
}
