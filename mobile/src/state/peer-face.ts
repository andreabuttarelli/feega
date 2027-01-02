import { lookForChat, type FeegoLook } from '../../../packages/faces/src';

type PeerFaceSource = { face?: FeegoLook; chat?: string | null; address?: string | null };
type ChatFace = { face?: FeegoLook } | null | undefined;

const chatOfAddress = (address: string | null | undefined): string | null => (address ? address.slice(address.lastIndexOf('/') + 1) : null);

export const peerChatId = (from: PeerFaceSource): string | null => from.chat ?? chatOfAddress(from.address);

export const peerLookOf = (from: PeerFaceSource, chat: ChatFace): FeegoLook | null => {
  if (from.face) {
    return from.face;
  }
  if (chat?.face) {
    return chat.face;
  }
  const chatId = peerChatId(from);

  return chatId ? lookForChat(chatId) : null;
};
