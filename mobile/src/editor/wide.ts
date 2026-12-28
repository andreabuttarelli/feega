import { Reach, editorFor } from '../state/editor-link';

export type Spot = { path: string; wide: boolean; host: string };

const HOME = '/';
const CHAT = '/thread/';
const EDITOR = '/editor';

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

  const fresh = !before || !before.wide || !before.host;

  return fresh || (chat && before.path !== now.path);
}
