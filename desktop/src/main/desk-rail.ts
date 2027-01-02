import { randomUUID } from 'node:crypto';
import { ChatRailOp, applyChatRail, emptyRail, railChangeOf, seedChatRail, type ChatRail, type ChatRailChange } from '../../../inspect/src/webview/chat-groups';
import { DeskAct } from '../../../inspect/src/webview/project-menu';

export type RailStore = {
  get: () => { chatRail: ChatRail | null };
  setChatRail: (rail: ChatRail) => void;
};

export const newGroupId = (): string => randomUUID();

const withOp = (key: string, chat: string): ChatRailChange | null => {
  try {
    const raw = JSON.parse(chat) as Record<string, unknown>;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }

    return railChangeOf({ ...raw, op: raw.op ?? key });
  } catch {
    return null;
  }
};

const parseChange = (key: string, chat: string): ChatRailChange | null => {
  const direct = railChangeOf(key) ?? railChangeOf(chat);
  if (direct) {
    return direct;
  }
  if (!key || !chat) {
    return null;
  }

  return withOp(key, chat);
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
  act: (act: DeskAct, key = '', chat = ''): boolean => {
    if (act !== DeskAct.ChatRail) {
      return false;
    }
    const change = parseChange(key, chat);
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
