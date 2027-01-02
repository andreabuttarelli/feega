import { cleanRail, type ChatRail } from '../../webview/chat-groups';
import { syncedOf, type SyncedRail } from '../../webview/rail-sync';
import { askOf, rowsOf, type InboxAskMessage, type InboxRows } from './inbox-share';

export type ReachAt = { key: string; url: string | null; secret: string };

export type SidebarState = 'working' | 'waiting';

export type SidebarFace = { shape: string; color: string; face: string };

export type SidebarEmpty = { chat: string; project: string; agent: string; face: SidebarFace | null };

export type Sidebar = { rail: ChatRail; synced?: SyncedRail; states: Record<string, SidebarState>; empty: SidebarEmpty[]; mark: string };

enum Word {
  Secret = 'feega-peer-secret ',
  Reached = 'feega-reached ',
  Reach = 'feega-reach ',
  Peers = 'feega-peers ',
  Sidebar = 'feega-sidebar ',
  Rail = 'feega-rail ',
  Inbox = 'feega-inbox ',
  InboxAsk = 'feega-inbox-ask '
}

const KEY = /^[0-9a-f]{16}$/;
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const MARK_MAX = 64;
const LIVE_STATES = new Set<string>(['working', 'waiting']);

const after = (word: Word, line: string): string | null => (line.startsWith(word) ? line.slice(word.length).trim() : null);

export const secretLine = (secret: string): string => `${Word.Secret}${secret}\n`;

export const secretIn = (line: string): string | null => after(Word.Secret, line) || null;

export const reachedLine = (at: ReachAt): string => `${Word.Reached}${JSON.stringify(at)}\n`;

export const reachedIn = (line: string): ReachAt | null => {
  const text = after(Word.Reached, line);
  if (text === null) {
    return null;
  }
  try {
    const at = JSON.parse(text) as Partial<ReachAt>;

    return typeof at.key === 'string' && typeof at.secret === 'string' && (at.url === null || typeof at.url === 'string') ? { key: at.key, url: at.url, secret: at.secret } : null;
  } catch {
    return null;
  }
};

export const reachLine = (key: string): string => `${Word.Reach}${key}`;

export const reachIn = (line: string): string | null => {
  const key = after(Word.Reach, line);

  return key !== null && KEY.test(key) ? key : null;
};

export const peersLine = (count: number): string => `${Word.Peers}${count}`;

export const peersIn = (line: string): number | null => {
  const count = after(Word.Peers, line);

  return count !== null && /^\d+$/.test(count) ? Number(count) : null;
};

const statesOf = (value: unknown): Record<string, SidebarState> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const states: Record<string, SidebarState> = {};
  for (const [id, state] of Object.entries(value)) {
    if (id === '' || typeof state !== 'string' || !LIVE_STATES.has(state)) {
      return null;
    }
    states[id] = state as SidebarState;
  }

  return states;
};

const faceOf = (value: unknown): SidebarFace | null | undefined => {
  if (value === null) {
    return null;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const face = value as Partial<SidebarFace>;
  if (typeof face.shape !== 'string' || typeof face.color !== 'string' || typeof face.face !== 'string') {
    return undefined;
  }
  if (face.shape === '' || face.color === '' || face.face === '') {
    return undefined;
  }

  return { shape: face.shape, color: face.color, face: face.face };
};

const emptiesOf = (value: unknown): SidebarEmpty[] | null => {
  if (!Array.isArray(value)) {
    return null;
  }
  const rows: SidebarEmpty[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }
    const item = raw as Partial<SidebarEmpty>;
    const face = faceOf(item.face);
    if (typeof item.chat !== 'string' || !SAFE_ID.test(item.chat) || typeof item.project !== 'string' || !SAFE_ID.test(item.project)) {
      return null;
    }
    if (typeof item.agent !== 'string' || item.agent === '' || face === undefined) {
      return null;
    }
    rows.push({ chat: item.chat, project: item.project, agent: item.agent, face });
  }

  return rows;
};

export const sidebarLine = (sidebar: Sidebar): string => `${Word.Sidebar}${JSON.stringify(sidebar)}\n`;

export const sidebarIn = (line: string): Sidebar | null => {
  const text = after(Word.Sidebar, line);
  if (text === null) {
    return null;
  }
  try {
    const raw = JSON.parse(text) as { rail?: unknown; synced?: unknown; states?: unknown; empty?: unknown; mark?: unknown } | null;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }
    if (!raw.rail || typeof raw.rail !== 'object' || Array.isArray(raw.rail)) {
      return null;
    }
    const synced = raw.synced === undefined ? undefined : syncedOf(raw.synced);
    if (raw.synced !== undefined && !synced) {
      return null;
    }
    const states = statesOf(raw.states);
    if (!states) {
      return null;
    }
    const empty = emptiesOf(raw.empty);
    if (!empty) {
      return null;
    }
    if (typeof raw.mark !== 'string' || raw.mark === '' || raw.mark.length > MARK_MAX) {
      return null;
    }

    return { ...(synced && { synced }), rail: cleanRail(raw.rail), states, empty, mark: raw.mark };
  } catch {
    return null;
  }
};

export const railLine = (synced: SyncedRail): string => `${Word.Rail}${JSON.stringify(synced)}\n`;

export const railIn = (line: string): SyncedRail | null => {
  const text = after(Word.Rail, line);
  if (text === null) {
    return null;
  }
  try {
    return syncedOf(JSON.parse(text));
  } catch {
    return null;
  }
};

const jsonAfter = (word: Word, line: string): unknown => {
  const text = after(word, line);
  if (text === null) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const inboxLine = (rows: InboxRows): string => `${Word.Inbox}${JSON.stringify(rows)}\n`;

export const inboxIn = (line: string): InboxRows | null => rowsOf(jsonAfter(Word.Inbox, line));

export const inboxAskLine = (ask: InboxAskMessage): string => `${Word.InboxAsk}${JSON.stringify(ask)}`;

export const inboxAskIn = (line: string): InboxAskMessage | null => askOf(jsonAfter(Word.InboxAsk, line));
