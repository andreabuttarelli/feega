import { randomUUID } from 'node:crypto';
import { ChatRailOp, applyChatRail, emptyRail, railChangeOf, seedChatRail, type ChatRail } from '../../../inspect/src/webview/chat-groups';

export type RailStore = {
  get: () => { chatRail: ChatRail | null };
  setChatRail: (rail: ChatRail) => void;
};

export const newGroupId = (): string => randomUUID();

const togetherIn = (rail: ChatRail, chat: string, others: readonly string[]): boolean =>
  rail.groups.some((group) => group.chats.includes(chat) && others.some((other) => group.chats.includes(other)));

const followRow = (rail: ChatRail, before: readonly string[], after: readonly string[], newId: () => string): ChatRail => {
  const stayed = after.filter((chat) => before.includes(chat));
  const arrived = after.filter((chat) => !before.includes(chat));
  const anchorOf = (chats: readonly string[]) => chats.find((chat) => rail.groups.some((group) => group.chats.includes(chat))) ?? chats[0];
  const anchor = anchorOf(stayed.length ? stayed : after);
  let next = rail;

  for (const chat of stayed.length ? arrived : after) {
    if (anchor && chat !== anchor) {
      next = applyChatRail(next, { op: ChatRailOp.Join, chat, target: anchor }, newId) ?? next;
    }
  }
  for (const chat of before) {
    if (!after.includes(chat) && togetherIn(next, chat, stayed)) {
      next = applyChatRail(next, { op: ChatRailOp.TakeOut, chat }, newId) ?? next;
    }
  }

  return next;
};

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
  meet: (before: readonly string[] = [], after: readonly string[] = []): boolean => {
    const rail = store.get().chatRail ?? emptyRail();
    const next = followRow(rail, before, after, newId);
    if (next === rail) {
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
