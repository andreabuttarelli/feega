import type { Thread } from '../transport/types';

export type Seen = Record<string, number>;

export const SEEN_KEY = 'feega.chats.seen';

export const withBaseline = (seen: Seen, threads: Thread[]): Seen => Object.fromEntries(threads.map((thread) => [thread.id, seen[thread.id] ?? thread.updatedAt]));

export const markSeen = (seen: Seen, id: string, at: number): Seen => ({ ...seen, [id]: Math.max(seen[id] ?? 0, at) });

export const isUnread = (thread: Thread, seen: Seen): boolean => !thread.running && thread.updatedAt > (seen[thread.id] ?? thread.updatedAt);
