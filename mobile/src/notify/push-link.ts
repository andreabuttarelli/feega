import { OWN_SCHEME } from '../auth/redirect';
import { ownChatOf } from '../cloud/chat-id';
import { legOf, linkTarget, OneChatMode } from '../transport/trail-leg';
import { isTrail, type Trails } from '../transport/trails';

export const LOCAL_NOTICE_ID = 'feega.decisions';

const PREFIX = `${OWN_SCHEME}://`;
const THREAD_PREFIX = 'thread/';
const INBOX = 'inbox';
const INBOX_QUERY = 'inbox?';
const INBOX_PREFIX = 'inbox/';
const SWIPES = 'swipes';
const SWIPES_QUERY = 'swipes?';
const FOCUS_PARAM = 'focus';
const NEW_CHAT = 'new';
const SOURCE_SEP = '|';
const UNSAFE_SEGMENT = /[\\/\u0000-\u001f\u007f]/;
const CONTROL = /[\u0000-\u001f\u007f]/;

export enum PushTarget {
  Chats = 'chats',
  Inbox = 'inbox',
  Thread = 'thread'
}

export type PushRoute =
  | { kind: PushTarget.Chats }
  | { kind: PushTarget.Inbox; focus: string | null }
  | { kind: PushTarget.Thread; id: string };

export type NoticeTap = { id: string; link: unknown };

const CHATS: PushRoute = { kind: PushTarget.Chats };

const decodeSegment = (raw: string): string | null => {
  if (raw === '' || raw.includes('/') || raw.includes('?') || raw.includes('#')) {
    return null;
  }

  try {
    const decoded = decodeURIComponent(raw);
    if (decoded === '' || decoded === '.' || decoded === '..' || UNSAFE_SEGMENT.test(decoded)) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
};

const parseFocus = (query: string): string | null => {
  if (query.includes('#')) {
    return null;
  }

  const params = new URLSearchParams(query);
  const keys = [...params.keys()];
  if (keys.length !== 1 || keys[0] !== FOCUS_PARAM) {
    return null;
  }

  const value = params.get(FOCUS_PARAM) ?? '';
  if (value === '' || CONTROL.test(value)) {
    return null;
  }

  return value;
};

export function parsePushLink(raw: unknown): PushRoute {
  if (typeof raw !== 'string' || !raw.startsWith(PREFIX)) {
    return CHATS;
  }

  const rest = raw.slice(PREFIX.length);
  if (rest === '') {
    return CHATS;
  }

  if (rest === SWIPES || rest === INBOX) {
    return { kind: PushTarget.Inbox, focus: null };
  }

  if (rest.startsWith(SWIPES_QUERY)) {
    const focus = parseFocus(rest.slice(SWIPES_QUERY.length));

    return focus ? { kind: PushTarget.Inbox, focus } : CHATS;
  }

  if (rest.startsWith(INBOX_QUERY)) {
    const focus = parseFocus(rest.slice(INBOX_QUERY.length));

    return focus ? { kind: PushTarget.Inbox, focus } : CHATS;
  }

  if (rest.startsWith(INBOX_PREFIX)) {
    const focus = decodeSegment(rest.slice(INBOX_PREFIX.length));

    return focus ? { kind: PushTarget.Inbox, focus } : CHATS;
  }

  if (rest.startsWith(THREAD_PREFIX)) {
    const id = decodeSegment(rest.slice(THREAD_PREFIX.length));

    return id ? { kind: PushTarget.Thread, id } : CHATS;
  }

  return CHATS;
}

export class TapGate {
  private readonly seen = new Set<string>();

  take(tap: NoticeTap | null): PushRoute | null {
    if (!tap || tap.id === '' || tap.id === LOCAL_NOTICE_ID || this.seen.has(tap.id)) {
      return null;
    }

    this.seen.add(tap.id);

    return parsePushLink(tap.link);
  }
}

export function findChatId(trails: Trails, threads: { id: string }[], raw: string, mode: OneChatMode): string {
  if (raw === NEW_CHAT) {
    return NEW_CHAT;
  }

  const target = linkTarget(trails, raw, mode);
  if (isTrail(target) || target.includes(SOURCE_SEP)) {
    return target;
  }

  if (mode === OneChatMode.On) {
    const trail = trails.all().find((one) => one.legs.some((leg) => ownChatOf(leg.chat) === target));
    if (trail) {
      return trail.id;
    }
  }

  const found = threads.find((thread) => thread.id === target || ownChatOf(legOf(trails, thread.id, mode).chat) === target);

  return found ? found.id : target;
}

export const matchesFocus = (members: string[], target: string | null): boolean =>
  target !== null && members.some((member) => member === target || ownChatOf(member) === target);
