import { editNameOf, isTracked } from '../edit-receipts';
import { ToHost, type HostMessage } from '../messages';

export type WayBack = { route: string; board: string | null; lost: string[] };

export const BACK_MAX_CHARS = 4000;

const PARAM = 'back';
const LOST_MAX = 5;
const NAME_MAX_CHARS = 80;
const ROUTE_MAX_CHARS = 500;
const LEFT_BY_ENCODING = /[!'()*~]/g;
const PLACE = / at (?:.*\/)?([^/:]+):\d+:\d+$/;

const strict = (text: string) => encodeURIComponent(text).replace(LEFT_BY_ENCODING, (char) => `%${char.charCodeAt(0).toString(16)}`);

const UNTRACKED_NAMES: Partial<Record<ToHost, string>> = {
  [ToHost.Undo]: 'undo',
  [ToHost.TurnUndo]: 'undo',
  [ToHost.Redo]: 'redo',
  [ToHost.Revert]: 'a discarded change',
  [ToHost.SeoWrite]: 'page SEO',
  [ToHost.TranslationWrite]: 'a translation',
  [ToHost.NewPage]: 'a new page',
  [ToHost.AiSend]: 'a chat message'
};

export function lostNameOf(message: HostMessage): string[] {
  if (isTracked(message)) {
    return [editNameOf(message).replace(PLACE, ' in $1').slice(0, NAME_MAX_CHARS)];
  }

  const name = UNTRACKED_NAMES[message.kind];

  return name ? [name] : [];
}

export function backOf({ route, board, lost }: WayBack): string {
  const more = lost.length - LOST_MAX;
  const named = more > 0 ? [...lost.slice(0, LOST_MAX), `${more} more`] : lost;
  const full = `${PARAM}=${strict(JSON.stringify({ route: route.slice(0, ROUTE_MAX_CHARS), board, lost: named }))}`;

  return full.length <= BACK_MAX_CHARS ? full : `${PARAM}=${strict(JSON.stringify({ route: '/', board: null, lost: [`${lost.length} edits`] }))}`;
}

const isText = (value: unknown): value is string => typeof value === 'string';

export function readBack(hash: string): WayBack | null {
  try {
    const { route, board, lost } = JSON.parse(new URLSearchParams(hash.replace(/^#/, '')).get(PARAM) ?? 'null') as Partial<WayBack>;
    if (!isText(route) || !route.startsWith('/') || !Array.isArray(lost)) {
      return null;
    }

    return { route, board: isText(board) ? board : null, lost: lost.filter(isText).slice(0, LOST_MAX + 1) };
  } catch {
    return null;
  }
}
