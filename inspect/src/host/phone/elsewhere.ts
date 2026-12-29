import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ChatRow } from '../chats/chat-files';
import { desktopSettingsPath, recentsOf } from '../home/recents';
import { stateDirFor } from '../state-dir';
import type { Wire } from './phone-standing';

const AWAY = 'away';
const SEPARATOR = ':';
const KEY_LENGTH = 16;
const CHATS_PER_PROJECT = 30;
const CHATS_DIR = join('.feega', 'chats');
const INDEX_FILE = 'index.json';
const IMAGES_DIR = 'chat-images';
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const HASH = /^[0-9a-f]{64}$/;
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

export type ElsewhereDeps = { projects: () => string[]; current: string; images?: (dir: string) => string };

export type Elsewhere = {
  hears: (text: string | null) => string | null;
  says: (message: Wire, reply: (text: string) => void) => boolean;
};

type Project = { dir: string; chats: string; key: string };

export const desktopProjects = (env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, home: string = homedir()): string[] => {
  try {
    return recentsOf(readFileSync(desktopSettingsPath(platform, env, home), 'utf8')).map((recent) => recent.dir);
  } catch {
    return [];
  }
};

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

const projectAt = (dir: string): Project | null => {
  const root = real(dir);
  const chats = root && inside(root, CHATS_DIR);

  return root && chats ? { dir: root, chats, key: createHash('sha256').update(root).digest('hex').slice(0, KEY_LENGTH) } : null;
};

const rowsOf = (project: Project): ChatRow[] => {
  try {
    const stored = JSON.parse(textOf(inside(project.chats, INDEX_FILE)) ?? '') as Record<string, ChatRow>;

    return Object.values(stored)
      .filter((row) => SAFE_ID.test(row.id))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, CHATS_PER_PROJECT);
  } catch {
    return [];
  }
};

const isAway = (value: unknown): value is string => typeof value === 'string' && value.startsWith(`${AWAY}${SEPARATOR}`);

export function elsewhere({ projects, current, images = (dir) => join(stateDirFor(dir), IMAGES_DIR) }: ElsewhereDeps): Elsewhere {
  const others = (): Project[] => {
    const own = real(current);

    return [...new Set(projects())].flatMap((dir) => projectAt(dir) ?? []).filter((project) => project.dir !== own);
  };

  const listed = () =>
    others().flatMap((project) =>
      rowsOf(project).map(({ id, agent, slug, title, createdAt, updatedAt }) => ({ id: [AWAY, project.key, id].join(SEPARATOR), agent, slug, parent: null, title, last: title, createdAt, updatedAt, running: false, waiting: false, queued: 0, cwd: project.dir, away: true }))
    );

  const resolve = (chat: string): { project: Project; id: string } | null => {
    const [, key, id, ...rest] = chat.split(SEPARATOR);
    const project = others().find((each) => each.key === key);

    return project && id && !rest.length && SAFE_ID.test(id) ? { project, id } : null;
  };

  const opened = (chat: string, request: unknown): object | null => {
    const found = resolve(chat);
    const row = found && rowsOf(found.project).find((each) => each.id === found.id);
    const text = row && textOf(inside(found.project.chats, `${found.id}.jsonl`));
    if (!row || text === null || text === undefined) {
      return null;
    }

    const items = text.split('\n').flatMap((line) => (line ? [JSON.parse(line) as object] : []));

    return { kind: 'ai-chat', request, chat, agent: row.agent, state: 'idle', items, modes: [], mode: null, configs: [] };
  };

  const picture = (chat: string, image: { hash?: unknown; mimeType?: unknown }): object | null => {
    const found = resolve(chat);
    const extension = EXTENSIONS[String(image.mimeType)];
    if (!found || !extension || typeof image.hash !== 'string' || !HASH.test(image.hash)) {
      return null;
    }

    const folder = real(images(found.project.dir));
    const path = folder && inside(folder, `${image.hash}.${extension}`);

    return path ? { kind: 'ai-image-data', hash: image.hash, mimeType: image.mimeType, data: readFileSync(path).toString('base64') } : null;
  };

  const ANSWERS: Record<string, (chat: string, message: Wire) => object | null> = {
    'ai-open': (chat, message) => opened(chat, message.request),
    'ai-image-get': (chat, message) => picture(chat, (message.image ?? {}) as { hash?: unknown; mimeType?: unknown })
  };

  return {
    hears: (text) => {
      if (text === null) {
        return null;
      }

      const message = JSON.parse(text) as { kind?: string; chats?: object[] };

      return message.kind === 'ai-chats' ? JSON.stringify({ ...message, chats: [...(message.chats ?? []), ...listed()] }) : text;
    },
    says: (message, reply) => {
      const chat = [message.chat, message.id].find(isAway);
      if (!chat) {
        return false;
      }

      const answer = ANSWERS[String(message.kind)]?.(chat, message);
      reply(JSON.stringify(answer ?? { kind: 'message-refused', of: message.kind, ...(typeof message.cid === 'string' && { cid: message.cid }) }));

      return true;
    }
  };
}
