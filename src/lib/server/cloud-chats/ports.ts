import type { OrgAction, OrgRole } from '$lib/org-roles';
import type { PictureStore } from './picture-ports';

export const CHAT_LIST_LIMIT = 200;
export const CHAT_TURN_LIMIT = 500;
export const CHAT_TITLE_MAX = 80;
export const PUT_TURNS_MAX = 20;
export const TURN_TEXT_MAX = 60000;
export const TURN_MID_MAX = 80;
export const AGENT_NAME_MAX = 60;
export const MACHINE_CHAT_MAX = 200;
export const MOVED_MIDS_MAX = 200;

export type TurnRole = 'user' | 'assistant';

export type ChatRow = {
  id: string;
  orgId: string;
  projectId: string;
  createdBy: string;
  agentName: string | null;
  machineChat: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TurnRow = {
  id: number;
  chatId: string;
  orgId: string;
  mid: string;
  role: TurnRole;
  authorId: string | null;
  sealed: string;
  movedAt: string | null;
  createdAt: string;
};

export type FirstTurn = {
  mid: string;
  role: 'user';
  sealed: string;
};

export type ChatListRow = ChatRow & {
  firstUser: FirstTurn | null;
  pending: number;
};

export type NewChat = {
  id: string;
  orgId: string;
  projectId: string;
  createdBy: string;
  agentName: string | null;
  machineChat: string | null;
  nowIso: string;
};

export type NewTurn = {
  chatId: string;
  orgId: string;
  mid: string;
  role: TurnRole;
  authorId: string;
  sealed: string;
  nowIso: string;
  pictures?: readonly string[];
};

export type ChatPatch = {
  agentName?: string | null;
  machineChat?: string | null;
  updatedAt: string;
};

export type ChatStore = {
  list(projectId: string, authorId: string, limit: number): Promise<ChatListRow[]>;
  find(id: string): Promise<ChatRow | null>;
  create(chat: NewChat): Promise<ChatRow>;
  touch(id: string, patch: ChatPatch): Promise<void>;
  put(chat: NewChat, turns: NewTurn[]): Promise<boolean>;
  turns(chatId: string, limit: number): Promise<TurnRow[]>;
  append(turns: NewTurn[]): Promise<boolean>;
  markMoved(chatId: string, machineChat: string, mids: readonly string[], nowIso: string): Promise<void>;
  remove(id: string): Promise<void>;
};

export type ProjectAccess = {
  userId: string;
  role: OrgRole;
  project: {
    id: string;
    orgId: string;
    personalOf: string | null;
  };
};

export type AccessGate = {
  identify(request: Request): Promise<string | Response>;
  open(token: string, projectId: string, action: OrgAction): Promise<ProjectAccess | Response>;
};

export type ChatDeps = {
  key: () => string | undefined;
  store: () => ChatStore;
  pictures: () => PictureStore;
  gate: AccessGate;
  now: () => string;
};
