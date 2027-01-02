import { randomUUID } from 'node:crypto';
import { ChatRailOp, applyChatRail, emptyRail, railChangeOf, seedChatRail, type ChatRail } from '../../../inspect/src/webview/chat-groups';

export type RailStore = {
  get: () => { chatRail: ChatRail | null };
  setChatRail: (rail: ChatRail) => void;
};

export const newGroupId = (): string => randomUUID();

export const railDesk = (store: RailStore, changed: () => void, newId: () => string = newGroupId) => ({
  rail: (): ChatRail => store.get().chatRail ?? emptyRail(),
  seed: (chats: readonly string[] | undefined): boolean => {
    const next = seedChatRail(store.get().chatRail, chats ?? [], newId);
    if (!next) {
      return false;
    }
    store.setChatRail(next);

    return true;
  },
  act: (said: string): boolean => {
    const change = railChangeOf(said);
    if (!change) {
      return false;
    }
    const next = applyChatRail(store.get().chatRail, change, newId);
    if (!next) {
      return false;
    }
    store.setChatRail(next);
    changed();

    return true;
  },
  forget: (chats: string[]): boolean => {
    const next = applyChatRail(store.get().chatRail, { op: ChatRailOp.Forget, chats }, newId);
    if (!next) {
      return false;
    }
    store.setChatRail(next);
    changed();

    return true;
  }
});
