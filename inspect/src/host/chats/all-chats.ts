import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { isPersonArchived, type ChatRow } from './chat-files';
import type { FeegoLook } from '../../../../packages/faces/src';
import { ChatState, type DeskChat, type UnsavedChat } from '../../webview/project-menu';
import { ownsChat } from '../share/chat-ledger';

export { ChatState };

export type AllChat = DeskChat;

export type IndexedProject = { dir: string; chats: string; key: string };

export type AllChatsProject = {
  key?: string;
  dir: string;
  name?: string;
  icon?: string | null;
  state?: ChatState;
  live?: ChatState;
  closed?: boolean;
  open?: boolean;
  scene?: readonly string[];
  working?: boolean;
  waiting?: number;
  workingChats?: readonly string[];
  waitingChats?: readonly string[];
  unsaved?: readonly UnsavedChat[];
  indexed?: IndexedProject | null;
};

export type AllChatsOptions = {
  viewer?: string | null;
  me?: string | null;
  owner?: string | null;
  userId?: string | null;
  viewerId?: string | null;
  person?: string | null;
  fallbackOwner?: string;
  reader?: (project: IndexedProject) => ChatRow[];
  limit?: number;
};

export type AllChatsInput =
  | AllChatsProject[]
  | (AllChatsOptions & {
      projects?: AllChatsProject[];
      open?: Array<string | AllChatsProject>;
      recent?: Array<string | AllChatsProject>;
    });

type IndexRow = ChatRow & { face?: FeegoLook | null };

const CHATS_DIR = join('.feega', 'chats');
const INDEX_FILE = 'index.json';
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const KEY_LENGTH = 16;
export const CHAT_ROWS_LIMIT = 200;

const real = (path: string): string | null => {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
};

const inside = (folder: string, name: string): string | null => {
  const path = join(folder, name);

  return real(path) === path ? path : null;
};

const textOf = (path: string | null): string | null => {
  try {
    return path === null ? null : readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

export const projectKey = (root: string): string => createHash('sha256').update(root).digest('hex').slice(0, KEY_LENGTH);

export const dirKey = (dir: string): string | null => {
  const root = real(dir);

  return root ? projectKey(root) : null;
};

const newestOf = (text: string, limit: number): ChatRow[] => {
  try {
    return Object.values(JSON.parse(text) as Record<string, IndexRow>)
      .filter((row) => SAFE_ID.test(row.id) && !row.deleted)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit)
      .map((row) => row as ChatRow & { face?: FeegoLook | null });
  } catch {
    return [];
  }
};

const projects = new Map<string, IndexedProject>();

export const chatsProject = (dir: string): IndexedProject | null => {
  const known = projects.get(dir);
  if (known) {
    return known;
  }
  const root = real(dir);
  const chats = root && inside(root, CHATS_DIR);
  if (!root || !chats) {
    return null;
  }
  const found = { dir: root, chats, key: projectKey(root) };
  projects.set(dir, found);

  return found;
};

export const indexReader = (limit: number = Number.POSITIVE_INFINITY) => {
  const read = new Map<string, { stamp: string; rows: ChatRow[] }>();

  return (project: IndexedProject): ChatRow[] => {
    let stamp: string;
    try {
      const found = statSync(join(project.chats, INDEX_FILE));
      stamp = `${found.mtimeMs}:${found.size}`;
    } catch {
      if (!existsSync(project.dir)) {
        return read.get(project.key)?.rows ?? [];
      }
      read.delete(project.key);
      return [];
    }
    const known = read.get(project.key);
    if (known?.stamp === stamp) {
      return known.rows;
    }
    const path = inside(project.chats, INDEX_FILE);
    if (!path) {
      return [];
    }

    const rows = newestOf(textOf(path) ?? '', limit);
    read.set(project.key, { stamp, rows });

    return rows;
  };
};

const sharedReader = indexReader();

export const chatExists = (dir: string, chat: string, keeper?: string | null): boolean => {
  const found = chatsProject(dir);

  return Boolean(found && sharedReader(found).some((row) => row.id === chat && ownsChat(row.author, undefined, keeper)));
};

const asProject = (value: string | AllChatsProject, fallback: ChatState): AllChatsProject =>
  typeof value === 'string' ? { key: value, dir: value, name: basename(value), icon: null, state: fallback } : value;

const projectState = (project: AllChatsProject): ChatState => {
  if (project.closed) {
    return ChatState.Idle;
  }
  const given = project.state ?? project.live;
  if (given !== undefined) {
    return given;
  }
  if (project.working) {
    return ChatState.Working;
  }

  return (project.waiting ?? 0) > 0 ? ChatState.Waiting : ChatState.Idle;
};

const chatState = (project: AllChatsProject, chat: string): ChatState => {
  if (project.waitingChats?.includes(chat)) {
    return ChatState.Waiting;
  }
  if (project.workingChats?.includes(chat)) {
    return ChatState.Working;
  }
  if (project.waitingChats !== undefined || project.workingChats !== undefined) {
    return ChatState.Idle;
  }

  return projectState(project);
};

const onePerChat = (rows: readonly AllChat[]): AllChat[] => {
  const seen = new Set<string>();

  return rows.filter((row) => !seen.has(row.chat) && seen.add(row.chat));
};

const isOpen = (project: AllChatsProject, chat: string): boolean => project.scene?.includes(chat) === true;

const normalize = (input: AllChatsInput, options: AllChatsOptions) => {
  if (Array.isArray(input)) {
    return { projects: input, options };
  }
  const open = (input.open ?? []).map((one) => asProject(one, ChatState.Idle));
  const recent = (input.recent ?? []).map((one) => asProject(one, ChatState.Idle));

  return { projects: input.projects ?? [...open, ...recent], options: { ...input, ...options } };
};

const ownerOf = (options: AllChatsOptions): string | null | undefined =>
  options.viewer ?? options.me ?? options.owner ?? options.userId ?? options.viewerId ?? options.person;

export function allChats(input: AllChatsInput, extra: AllChatsOptions | string | null = {}): AllChat[] {
  const settings = typeof extra === 'string' ? { viewer: extra } : (extra ?? {});
  const { projects: listed, options } = normalize(input, settings);
  const reader = options.reader ?? sharedReader;
  const owner = ownerOf(options);
  const limit = options.limit ?? CHAT_ROWS_LIMIT;
  const seen = new Set<string>();

  const rows = listed
    .flatMap((project) => {
      const key = project.key ?? project.dir;
      const found = project.indexed === undefined ? chatsProject(project.dir) : project.indexed;
      if (!found || seen.has(found.key)) {
        return [];
      }
      seen.add(found.key);

      return [...(project.unsaved ?? []).map((row) => ({ ...row, createdAt: row.updatedAt, archived: false })), ...reader(found)]
        .filter((row) => row.title.trim() !== '' || isOpen(project, row.id))
        .filter((row) => ownsChat((row as IndexRow).author, owner, options.fallbackOwner ?? owner))
        .map((row): AllChat => ({
          project: key,
          projectKey: found.key,
          projectName: row.free === true ? '' : (project.name ?? basename(project.dir)),
          icon: project.icon ?? null,
          chat: row.id,
          title: row.title,
          agent: row.agent,
          slug: row.slug ?? null,
          face: (row as IndexRow).face ?? null,
          ...(row.name && { name: row.name }),
          author: row.author,
          archived: isPersonArchived(row),
          ...(isOpen(project, row.id) && { open: true }),
          ...(row.free === true && { free: true as const }),
          updatedAt: row.updatedAt,
          state: chatState(project, row.id)
        }));
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  return onePerChat(rows).slice(0, limit);
}
