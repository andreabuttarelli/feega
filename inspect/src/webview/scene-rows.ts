import { ChatState } from './project-menu';

export enum SceneRowKind {
  Chat = 'chat',
  Scene = 'scene'
}

export type SceneChat = {
  project: string;
  chat: string;
  title: string;
  updatedAt: number;
  state?: ChatState;
  icon?: string | null;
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

const NEW_CHAT_TITLE = 'new chat';

export const titleOf = (chat: { title: string }): string => chat.title || NEW_CHAT_TITLE;
