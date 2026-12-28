import type { ChatRow } from '../messages';

export enum ChatActivity {
  Waiting = 'waiting',
  Working = 'working'
}

export function activityOf(chats: ChatRow[], current: string | null): ChatActivity | null {
  const others = chats.filter((one) => !one.parent && one.id !== current);
  if (others.some((one) => one.waiting)) {
    return ChatActivity.Waiting;
  }

  return others.some((one) => one.running) ? ChatActivity.Working : null;
}
