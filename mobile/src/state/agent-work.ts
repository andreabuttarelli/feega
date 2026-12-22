import type { Thread } from '../transport/types';
import { ChoiceKind } from './new-chat';

type Whose = { kind: ChoiceKind; key: string };

const belongs = (who: Whose, chat: Thread): boolean => (who.kind === ChoiceKind.Team ? chat.slug === who.key : !chat.slug && chat.agent === who.key);

export const workLine = (who: Whose, chats: Thread[]): string | null => {
  const own = chats.filter((chat) => belongs(who, chat));
  const asking = own.filter((chat) => chat.waiting).length;

  if (asking > 0) {
    return `${asking} to answer`;
  }

  return own.some((chat) => chat.running) ? 'working' : null;
};
