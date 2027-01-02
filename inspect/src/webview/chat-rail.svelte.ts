import { ChatRailOp, applyChatRail, cleanRail, emptyRail, type ChatRail, type ChatRailChange } from './chat-groups';

export const LOCAL_RAIL_KEY = 'feega.rail.chats';

type RailPort = (change: ChatRailChange) => boolean;

let port: RailPort | null = null;
let groups = 0;

const readLocal = (): ChatRail | null => {
  try {
    const raw = localStorage.getItem(LOCAL_RAIL_KEY);

    return raw === null ? null : cleanRail(JSON.parse(raw));
  } catch {
    return null;
  }
};

let local = $state<ChatRail | null>(typeof localStorage === 'undefined' ? null : readLocal());

const newId = (): string => `group-${Date.now().toString(36)}-${++groups}`;

export const bindRailPort = (next: RailPort): void => {
  port = next;
};

export const localRail = (): ChatRail => local ?? emptyRail();

export const sendRail = (change: ChatRailChange): void => {
  if (port?.(change)) {
    return;
  }
  const next = applyChatRail(local, change, newId);
  if (!next) {
    return;
  }
  local = next;
  try {
    localStorage.setItem(LOCAL_RAIL_KEY, JSON.stringify(next));
  } catch {
    return;
  }
};

export const joinGroup = (chat: string, target: string | null | undefined): void => {
  if (!chat || !target || chat === target) {
    return;
  }
  sendRail({ op: ChatRailOp.Join, chat, target });
};
