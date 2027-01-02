import type { ChatRow } from '../messages';
import type { AllChat } from '../host/chats/all-chats';
import { ownsChat } from '../host/share/chat-ledger';
import { ChatState } from './project-menu';

export const openRows = (row: ChatRow | null, open: readonly string[]): ChatRow[] => (row && open.includes(row.id) ? [row] : []);

export function localChatsOf(rows: readonly ChatRow[], project: string, projectName: string, viewer: string | null | undefined): AllChat[] {
  return rows
    .filter((row) => ownsChat(row.author, viewer, viewer))
    .map((row) => ({
      project,
      projectName,
      icon: null,
      chat: row.id,
      title: row.title,
      agent: row.agent,
      slug: row.slug,
      face: row.face ?? null,
      ...(row.name && { name: row.name }),
      author: row.author,
      archived: row.archived === true,
      updatedAt: row.updatedAt,
      state: row.running ? ChatState.Working : row.waiting ? ChatState.Waiting : ChatState.Idle
    }));
}
