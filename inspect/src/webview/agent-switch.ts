import type { ChatRow } from '../messages';

const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

export function offWarning(slug: string, name: string, chats: ChatRow[]): string | null {
  const own = chats.filter((chat) => chat.slug === slug);
  const ids = new Set(own.map((chat) => chat.id));
  const delegated = chats.filter((chat) => chat.running && chat.parent && ids.has(chat.parent)).length;
  const queued = own.reduce((sum, chat) => sum + (chat.queued ?? 0), 0);
  const working = own.some((chat) => chat.running);
  if (!working && queued === 0 && delegated === 0) {
    return null;
  }

  const parts = [working ? 'is working' : 'is idle', ...(queued > 0 ? [`has ${plural(queued, 'queued message')}`] : []), ...(delegated > 0 ? [plural(delegated, 'delegated run')] : [])];
  const list = parts.length > 2 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts.join(' and ');

  return `${name} ${list}. Its current turn will finish, then nothing new starts.`;
}
