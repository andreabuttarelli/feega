import type { ChatRow } from '../messages';

let rows = $state.raw<ChatRow[]>([]);

export const chatFaces = {
  get rows(): ChatRow[] {
    return rows;
  },
  hear(next: ChatRow[]): void {
    rows = next;
  }
};
