import { untrack } from 'svelte';
import { finished, runningOf, tally, type Unread } from './agent-status';
import type { ChatRow } from '../messages';

export const focus = $state<{ slug: string | null; overlay: boolean; pinned: boolean; unread: Unread }>({ slug: null, overlay: false, pinned: false, unread: {} });

let before: Record<string, boolean> = {};

export function track(chats: ChatRow[]) {
  focus.unread = untrack(() => tally(focus.unread, finished(before, chats), focus.overlay && focus.slug ? [focus.slug] : []));
  before = runningOf(chats);
}

export function seen(slug: string) {
  delete focus.unread[slug];
}
