import { finished, runningOf, type Unread } from './agent-status';
import type { ChatRow } from '../messages';

export const focus = $state<{ slug: string | null; overlay: boolean; pinned: boolean; unread: Unread }>({ slug: null, overlay: false, pinned: false, unread: {} });

let before: Record<string, boolean> = {};

export function track(chats: ChatRow[]) {
  finished(before, chats)
    .filter((slug) => !(focus.overlay && focus.slug === slug))
    .forEach((slug) => (focus.unread[slug] = true));
  before = runningOf(chats);
}

export function seen(slug: string) {
  focus.unread[slug] = false;
}
