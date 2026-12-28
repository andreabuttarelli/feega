import { Reach, editorFor } from '../state/editor-link';

export type Spot = { path: string; wide: boolean; host: string };

const HOME = '/';
const CHAT = '/thread/';
const EDITOR = '/editor';
const SOURCE_SEPARATOR = '|';

export function chatOf(path: string): string | undefined {
  const id = path.startsWith(CHAT) ? decodeURIComponent(path.slice(CHAT.length)) : '';
  const cut = id.indexOf(SOURCE_SEPARATOR);

  return cut < 0 ? undefined : id.slice(cut + 1);
}

export function surfaceHost(path: string, computers: { id: string; online: boolean }[]): string {
  const link = path.startsWith(CHAT) ? editorFor(decodeURIComponent(path.slice(CHAT.length)), computers) : { reach: Reach.Unknown as const };
  if (link.reach === Reach.Unknown) {
    return computers.find((one) => one.online)?.id ?? '';
  }

  return link.reach === Reach.Ready ? link.host : '';
}

export function landsWide(before: Spot | null, now: Spot): boolean {
  const chat = now.path.startsWith(CHAT);
  if (!now.wide || !now.host || (now.path !== HOME && !chat) || before?.path === EDITOR) {
    return false;
  }

  if (chat) {
    return !before || before.path !== now.path;
  }

  return !before || !before.wide || !before.host;
}
