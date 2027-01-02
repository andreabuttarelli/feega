import { createHash } from 'node:crypto';
import type { ChatRail } from '../../../inspect/src/webview/chat-groups';
import type { SyncedRail } from '../../../inspect/src/webview/rail-sync';
import { ChatState, type DeskChat } from '../../../inspect/src/webview/project-menu';
import type { Sidebar, SidebarEmpty, SidebarState } from '../../../inspect/src/host/peer/desk-lines';

const LIVE: Record<ChatState, SidebarState | null> = {
  [ChatState.Idle]: null,
  [ChatState.Working]: 'working',
  [ChatState.Waiting]: 'waiting'
};
const MARK_CHARS = 16;

const markOf = (chats: readonly DeskChat[]): string => {
  const shown = chats.map((row) => [row.chat, row.title, row.name ?? '', row.projectName, row.archived === true]);

  return createHash('sha256').update(JSON.stringify(shown)).digest('hex').slice(0, MARK_CHARS);
};

const emptyOf = (chats: readonly DeskChat[]): SidebarEmpty[] =>
  chats
    .filter((row) => row.title.trim() === '')
    .map((row) => ({ chat: row.chat, project: row.projectKey ?? row.project, agent: row.agent, face: row.face }));

export const sidebarNews = (chats: readonly DeskChat[], rail: ChatRail, synced?: SyncedRail): Sidebar => {
  const states: Record<string, SidebarState> = {};
  for (const row of chats) {
    const state = LIVE[row.state];
    if (state) {
      states[row.chat] = state;
    }
  }

  return { ...(synced && { synced }), rail, states, empty: emptyOf(chats), mark: markOf(chats) };
};
