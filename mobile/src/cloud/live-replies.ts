export type LiveReplies = Record<string, string>;

let replies: LiveReplies = {};
const listeners = new Set<() => void>();

const publish = (next: LiveReplies): void => {
  replies = next;
  listeners.forEach((listener) => listener());
};

export const liveReplies = (): LiveReplies => replies;

export const watchReplies = (listener: () => void): (() => void) => {
  listeners.add(listener);

  return () => void listeners.delete(listener);
};

export const showReply = (mid: string, text: string): void => publish({ ...replies, [mid]: text });

export const dropReply = (mid: string): void => publish(Object.fromEntries(Object.entries(replies).filter(([one]) => one !== mid)));

export const keepReplies = (mids: string[]): void => publish(Object.fromEntries(Object.entries(replies).filter(([one]) => mids.includes(one))));
