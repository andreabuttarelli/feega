import type { ChatRow } from '../messages';

export enum AgentStatus {
  Idle = 'idle',
  Working = 'working',
  Done = 'done',
  NeedsReply = 'needs-reply'
}

export type Unread = Record<string, boolean>;

export function statusOf(slug: string, chats: ChatRow[], unread: Unread, needsReply: string | null): AgentStatus {
  if (needsReply === slug) {
    return AgentStatus.NeedsReply;
  }
  if (chats.some((chat) => chat.slug === slug && chat.running)) {
    return AgentStatus.Working;
  }

  return unread[slug] ? AgentStatus.Done : AgentStatus.Idle;
}

export const finished = (before: Record<string, boolean>, chats: ChatRow[]): string[] =>
  chats.flatMap((chat) => (chat.slug && before[chat.id] && !chat.running ? [chat.slug] : []));

export const runningOf = (chats: ChatRow[]): Record<string, boolean> => Object.fromEntries(chats.map((chat) => [chat.id, chat.running]));

export const lastTitle = (slug: string, chats: ChatRow[]): string => chats.filter((chat) => chat.slug === slug).sort((a, b) => b.updatedAt - a.updatedAt)[0]?.title ?? '';
