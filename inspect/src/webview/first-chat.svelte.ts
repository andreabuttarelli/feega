import type { Item } from '../host/ai/transcript';
import { chatState, type ChatState } from './ai-state.svelte';

export type FirstChat = { chat: string | null; items: Item[]; draft: string; agent: string | null; scroll: number | null };

export const firstChatOf = (shell: { firstChat?: () => FirstChat | null } | undefined): FirstChat | null => shell?.firstChat?.() ?? null;

export function firstStoreOf(given: FirstChat | null): ChatState {
  const store = chatState();
  if (!given) {
    return store;
  }
  store.chat = given.chat;
  store.items = given.items;
  store.agent = given.agent;
  store.draft = given.draft || null;

  return store;
}
