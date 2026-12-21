import type { ChatRow } from '../messages';
import { AgentStatus, lastTitle, statusOf, type Unread } from './agent-status';

export type ChatListRow = { slug: string; title: string; status: AgentStatus; worktree: string };

const URGENCY: Record<AgentStatus, number> = {
  [AgentStatus.NeedsReply]: 0,
  [AgentStatus.Working]: 1,
  [AgentStatus.Done]: 2,
  [AgentStatus.Idle]: 3
};

export const worktreeName = (cwd: string | undefined): string => cwd?.split('/').filter(Boolean).at(-1) ?? '';

const latestCwd = (slug: string, chats: ChatRow[]): string | undefined => chats.filter((chat) => chat.slug === slug).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.cwd;

export function listRows(slugs: string[], chats: ChatRow[], waiting: string[], unread: Unread): ChatListRow[] {
  const rows = slugs.map((slug) => ({ slug, title: lastTitle(slug, chats), status: statusOf(slug, chats, unread, waiting.includes(slug) ? slug : null), worktree: worktreeName(latestCwd(slug, chats)) }));

  return rows.map((row, at) => ({ row, at })).sort((a, b) => URGENCY[a.row.status] - URGENCY[b.row.status] || a.at - b.at).map(({ row }) => row);
}
