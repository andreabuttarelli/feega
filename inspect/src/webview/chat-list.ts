import type { ChatRow } from '../messages';
import { AgentStatus, type Unread } from './agent-status';

const URGENCY: Record<AgentStatus, number> = {
  [AgentStatus.NeedsReply]: 0,
  [AgentStatus.Working]: 1,
  [AgentStatus.Done]: 2,
  [AgentStatus.Idle]: 3
};

export const worktreeName = (cwd: string | undefined): string => cwd?.split('/').filter(Boolean).at(-1) ?? '';

const EMPTY_TITLE = 'New chat';

export type ProjectRow = { id: string; slug: string; title: string; status: AgentStatus; worktree: string };

function statusOfChat(chat: ChatRow, latest: boolean, unread: Unread): AgentStatus {
  if (chat.waiting) {
    return AgentStatus.NeedsReply;
  }
  if (chat.running) {
    return AgentStatus.Working;
  }

  return latest && (unread[chat.slug ?? ''] ?? 0) > 0 ? AgentStatus.Done : AgentStatus.Idle;
}

export function projectRows(chats: ChatRow[], unread: Unread): ProjectRow[] {
  const mine = chats.filter((chat) => chat.slug !== null && !chat.parent).sort((a, b) => b.updatedAt - a.updatedAt);
  const latest = new Set(mine.map((chat) => chat.slug).filter((slug, at, all) => all.indexOf(slug) === at).map((slug) => mine.find((chat) => chat.slug === slug)!.id));
  const rows = mine.map((chat) => ({ id: chat.id, slug: chat.slug!, title: chat.title || EMPTY_TITLE, status: statusOfChat(chat, latest.has(chat.id), unread), worktree: worktreeName(chat.cwd) }));

  return rows.map((row, at) => ({ row, at })).sort((a, b) => URGENCY[a.row.status] - URGENCY[b.row.status] || a.at - b.at).map(({ row }) => row);
}
