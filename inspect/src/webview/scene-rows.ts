import { ChatState } from './project-menu';

export enum SceneRowKind {
  Chat = 'chat',
  Scene = 'scene'
}

export enum SceneListMode {
  Grouped = 'grouped',
  Singles = 'singles'
}

export type SceneChat = {
  project: string;
  chat: string;
  title: string;
  updatedAt: number;
  state?: ChatState;
  icon?: string | null;
};

export type SceneRowsInput = {
  scene: readonly string[];
  currentChat?: string | null;
  currentProject?: string;
  mode?: SceneListMode;
};

export type SingleSceneRow<T extends SceneChat> = { kind: SceneRowKind.Chat; chat: T };

export type GroupSceneRow<T extends SceneChat> = {
  kind: SceneRowKind.Scene;
  project: string;
  chats: T[];
  lead: T;
  title: string;
  updatedAt: number;
  state: ChatState;
  faces: T[];
  extra: number;
};

export type SceneRow<T extends SceneChat> = SingleSceneRow<T> | GroupSceneRow<T>;

const MAX_FACES = 3;
const NEW_CHAT_TITLE = 'new chat';

export const titleOf = (chat: { title: string }): string => chat.title || NEW_CHAT_TITLE;

const stateOf = (chats: readonly SceneChat[]): ChatState => {
  if (chats.some((chat) => chat.state === ChatState.Waiting)) {
    return ChatState.Waiting;
  }
  if (chats.some((chat) => chat.state === ChatState.Working)) {
    return ChatState.Working;
  }

  return ChatState.Idle;
};

const newestOf = <T extends SceneChat>(chats: readonly T[]): T =>
  chats.reduce((best, chat) => (chat.updatedAt > best.updatedAt ? chat : best));

const leadOf = <T extends SceneChat>(chats: readonly T[], input: SceneRowsInput): T => {
  if (input.currentProject !== chats[0]!.project || !input.currentChat) {
    return newestOf(chats);
  }

  return chats.find((chat) => chat.chat === input.currentChat) ?? newestOf(chats);
};

const groupOf = <T extends SceneChat>(project: string, members: readonly T[], input: SceneRowsInput): GroupSceneRow<T> => {
  const lead = leadOf(members, input);
  const rest = members.filter((chat) => chat !== lead).sort((a, b) => b.updatedAt - a.updatedAt);
  const chats = [lead, ...rest];

  return {
    kind: SceneRowKind.Scene,
    project,
    chats,
    lead,
    title: chats.map(titleOf).join(', '),
    updatedAt: Math.max(...members.map((chat) => chat.updatedAt)),
    state: stateOf(members),
    faces: chats.slice(0, MAX_FACES),
    extra: Math.max(0, chats.length - MAX_FACES)
  };
};

export function sceneRows<T extends SceneChat>(chats: readonly T[], input: SceneRowsInput): SceneRow<T>[] {
  if (input.mode === SceneListMode.Singles) {
    return chats.map((chat) => ({ kind: SceneRowKind.Chat, chat }));
  }
  const ids = new Set(input.scene);
  const onScene = (chat: T): boolean =>
    ids.has(chat.chat) || (chat.project === input.currentProject && chat.chat === input.currentChat);
  const groups = new Map<string, { members: T[]; anchor: number }>();

  chats.forEach((chat, index) => {
    if (!onScene(chat)) {
      return;
    }
    const group: { members: T[]; anchor: number } = groups.get(chat.project) ?? { members: [], anchor: index };
    group.members.push(chat);
    const anchor = chats[group.anchor] ?? chat;
    if (chat.updatedAt > anchor.updatedAt) {
      group.anchor = index;
    }
    groups.set(chat.project, group);
  });

  const rows: SceneRow<T>[] = [];

  chats.forEach((chat, index) => {
    if (!onScene(chat)) {
      rows.push({ kind: SceneRowKind.Chat, chat });
      return;
    }
    const group = groups.get(chat.project)!;
    if (group.members.length < 2) {
      rows.push({ kind: SceneRowKind.Chat, chat });
      return;
    }
    if (index === group.anchor) {
      rows.push(groupOf(chat.project, group.members, input));
    }
  });

  return rows;
}
