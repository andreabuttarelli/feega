import { identityOf, nameOf, type FeegoLook, type NamedChat } from '../../../packages/faces/src';
import { isAway } from './away';

type Listed = NamedChat & { cwd?: string };

export type Person = { persona?: string; face?: FeegoLook };

const ownId = (id: string): string => (isAway(id) ? id.slice(id.lastIndexOf(':') + 1) : id);

export function peopleIn<T extends Listed>(chats: T[]): (T & Person)[] {
  const native = chats.map((chat) => ({ ...chat, id: ownId(chat.id) }));

  return chats.map((chat, at) => {
    if (chat.name && chat.face) {
      return { ...chat, persona: chat.named ? chat.title : chat.name };
    }
    const project = native.filter((one) => one.cwd === chat.cwd);
    const found = identityOf(project, native[at].id);
    const persona = chat.named ? chat.title : (chat.name ?? nameOf(project, native[at].id));
    const face = chat.face ?? found?.face;

    return face ? { ...chat, ...(persona && { persona }), face } : chat;
  });
}
