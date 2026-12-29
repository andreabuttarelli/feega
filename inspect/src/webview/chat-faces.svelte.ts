import { untrack } from 'svelte';
import type { FeegoLook } from '../../../packages/faces/src';
import type { ChatRow } from '../messages';

let rows = $state.raw<ChatRow[]>([]);
let unlisted = $state.raw<Record<string, FeegoLook>>({});

export const chatFaces = {
  get rows(): ChatRow[] {
    return rows;
  },
  worn(chat: string): FeegoLook | undefined {
    return unlisted[chat];
  },
  wear(chat: string, look: FeegoLook): void {
    unlisted = { ...unlisted, [chat]: look };
  },
  hear(next: ChatRow[]): void {
    rows = next;
    const listed = new Set(next.map((row) => row.id));
    unlisted = Object.fromEntries(Object.entries(untrack(() => unlisted)).filter(([chat]) => !listed.has(chat)));
  }
};
