import type { Thread } from '../transport/types';

const isWaiting = (thread: Thread): boolean => thread.last === '' && !thread.running && thread.parent == null;

export function joinedSince(before: Thread[] | null, now: Thread[]): Thread | null {
  if (before === null) {
    return null;
  }
  const known = new Set(before.map((thread) => thread.id));

  return now.find((thread) => !known.has(thread.id) && isWaiting(thread)) ?? null;
}
