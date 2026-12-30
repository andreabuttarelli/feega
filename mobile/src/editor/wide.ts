import { Reach, editorFor } from '../state/editor-link';

export type Spot = { path: string; wide: boolean; host: string };

export enum FrontDoor {
  Editor = 'editor',
  Start = 'start'
}

const HOME = '/';
const CHAT = '/thread/';
const EDITOR = '/editor';
const NEW_CHAT = '/thread/new';
const SOURCE_SEPARATOR = '|';

export function chatOf(path: string): string | undefined {
  const id = path.startsWith(CHAT) ? decodeURIComponent(path.slice(CHAT.length)) : '';
  const cut = id.indexOf(SOURCE_SEPARATOR);

  return cut < 0 ? undefined : id.slice(cut + 1);
}

export const chatIdOf = (host: string, chat: string): string => `${host}${SOURCE_SEPARATOR}${chat}`;

export function surfaceHost(path: string, computers: { id: string; online: boolean }[]): string {
  const link = path.startsWith(CHAT) ? editorFor(decodeURIComponent(path.slice(CHAT.length)), computers) : { reach: Reach.Unknown as const };
  if (link.reach === Reach.Unknown) {
    return computers.find((one) => one.online)?.id ?? '';
  }

  return link.reach === Reach.Ready ? link.host : '';
}

const HELD_BY: Record<FrontDoor, string[]> = {
  [FrontDoor.Editor]: [],
  [FrontDoor.Start]: [HOME, NEW_CHAT]
};

export function landsWide(before: Spot | null, now: Spot, door = FrontDoor.Editor): boolean {
  if (HELD_BY[door].includes(now.path)) {
    return false;
  }

  const chat = now.path.startsWith(CHAT);
  if (!now.wide || !now.host || (now.path !== HOME && !chat) || before?.path === EDITOR) {
    return false;
  }

  if (chat) {
    return !before || before.path !== now.path;
  }

  return !before || !before.wide || !before.host;
}
