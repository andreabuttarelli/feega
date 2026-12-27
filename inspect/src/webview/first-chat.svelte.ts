import type { Item } from '../host/ai/transcript';
import { chatState, type ChatState } from './ai-state.svelte';

export type FirstChat = { chat: string | null; items: Item[]; draft: string; agent: string | null; scroll: number | null };

export function takeFirst(store: ChatState, given: FirstChat, talked: boolean) {
  store.chat = given.chat;
  store.agent = given.agent;
  if (!talked) {
    store.items = given.items;
  }
  if (given.draft && !store.typed) {
    store.draft = given.draft;
  }
}

export function firstStoreOf(given: FirstChat | null): ChatState {
  const store = chatState();
  if (!given) {
    return store;
  }
  takeFirst(store, given, false);

  return store;
}
