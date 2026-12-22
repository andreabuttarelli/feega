import { untrack } from 'svelte';
import { finished, runningOf, tally, type Unread } from './agent-status';
import type { ChatRow } from '../messages';

export const focus = $state<{ slug: string | null; unread: Unread }>({ slug: null, unread: {} });

let before: Record<string, boolean> = {};

export function track(chats: ChatRow[], reading: string[] = []) {
  focus.unread = untrack(() => tally(focus.unread, finished(before, chats), reading));
  before = runningOf(chats);
}

export function seen(slug: string) {
  delete focus.unread[slug];
}
