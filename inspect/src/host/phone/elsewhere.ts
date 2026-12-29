import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import type { ChatRow } from '../chats/chat-files';
import { awayLines, heldNotice, type AwayPhone, type Reach } from '../peer/away-lines';
import { keptChats } from '../peer/kept';
import { DESKTOP_SETTINGS_ENV, desktopSettingsPath, recentsOf } from '../home/recents';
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
const LIST_MARK = '"ai-chats"';
const PROJECT_CHAT = 'project';
const HASH = /^[0-9a-f]{64}$/;
const OPENS_LINE = 'ai-send';
const TAKE_BACK = 'phone-take-back';
const TAKEN_BACK = 'phone-taken-back';
const CARRIED = [OPENS_LINE, 'ai-open', 'ai-image-get', 'ai-cancel', 'ai-answer', 'ai-queue-edit', 'ai-queue-remove', 'ai-mode', 'ai-config', 'ai-retry'];
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

export const RETRY_MS = 30_000;

export type ElsewhereDeps = { projects: () => string[]; current: string; images?: (dir: string) => string; reach?: Reach; retry?: number[]; retryMs?: number; pending?: () => boolean };

export type Elsewhere = {
  hears: (text: string | null) => string | null;
  says: (message: Wire, phone: AwayPhone) => boolean;
  gone: (phone: AwayPhone) => void;
  refresh: () => void;
};

type Project = { dir: string; listed: string; chats: string; key: string; ghost?: true };

export const projectKey = (root: string): string => createHash('sha256').update(root).digest('hex').slice(0, KEY_LENGTH);

export const desktopProjects = (env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, home: string = homedir()): string[] => {
  try {
    return recentsOf(readFileSync(env[DESKTOP_SETTINGS_ENV] || desktopSettingsPath(platform, env, home), 'utf8')).map((recent) => recent.dir);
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

  return root && chats ? { dir: root, listed: dir, chats, key: projectKey(root) } : null;
};

const ghostOf = (dir: string): Project => ({ dir, listed: dir, chats: join(dir, CHATS_DIR), key: projectKey(dir), ghost: true });

const newestOf = (text: string): ChatRow[] => {
  try {
    return Object.values(JSON.parse(text) as Record<string, ChatRow>)
      .filter((row) => SAFE_ID.test(row.id))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, CHATS_PER_PROJECT);
  } catch {
    return [];
  }
};

const indexReader = () => {
  const read = new Map<string, { stamp: string; rows: ChatRow[] }>();

  const cached = (project: Project): ChatRow[] => (real(project.dir) === null ? (read.get(project.key)?.rows ?? []) : []);

  return (project: Project): ChatRow[] => {
    const path = inside(project.chats, INDEX_FILE);
    if (!path) {
      return cached(project);
    }

    try {
      const { mtimeMs, size } = statSync(path);
      const stamp = `${mtimeMs}:${size}`;
      const known = read.get(project.key);
      if (known?.stamp === stamp) {
        return known.rows;
      }

      const rows = newestOf(textOf(path) ?? '');
      read.set(project.key, { stamp, rows });

      return rows;
    } catch {
      return cached(project);
    }
  };
};

const itemsOf = (text: string): object[] =>
  text.split('\n').flatMap((line) => {
    try {
      return line ? [JSON.parse(line) as object] : [];
    } catch {
      return [];
    }
  });

const attempt = <T>(work: () => T, otherwise: T): T => {
  try {
    return work();
  } catch {
    return otherwise;
  }
};

const isAway = (value: unknown): value is string => typeof value === 'string' && value.startsWith(`${AWAY}${SEPARATOR}`);

export function elsewhere({ projects, current, images = (dir) => join(stateDirFor(dir), IMAGES_DIR), reach, retry, retryMs = RETRY_MS, pending }: ElsewhereDeps): Elsewhere {
  const rowsOf = indexReader();
  const lines = reach && awayLines(reach, retry);
  const known = new Map<string, Project>();
  const phones = new Set<AwayPhone>();
  let base: object | null = null;
  let presented = '';
  let timer: ReturnType<typeof setTimeout> | null = null;

  function retryLater(unreadable: boolean): void {
    if (!unreadable) {
      timer && clearTimeout(timer);
      timer = null;

      return;
    }
    if (timer) {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      attempt(refresh, undefined);
    }, retryMs);
    timer.unref?.();
  }

  function others(): Project[] {
    const own = real(current);
    const dirs = [...new Set(projects())];
    let unreadable = false;
    const found = dirs.flatMap((dir) => {
      const project = projectAt(dir);
      if (project) {
        known.set(dir, project);

        return project.dir === own ? [] : [project];
      }
      if (real(dir) === null) {
        unreadable = true;
        if (dir === current) {
          return [];
        }
        const kept = known.get(dir);

        return kept && kept.dir !== own ? [kept] : [ghostOf(dir)];
      }
      const kept = known.get(dir);

      return kept && kept.dir !== own ? [kept] : [];
    });
    const wanted = new Set(dirs);
    [...known.keys()].filter((dir) => !wanted.has(dir)).forEach((dir) => known.delete(dir));
    retryLater(unreadable || Boolean(pending?.()));

    return found;
  }

  const chatsOf = (project: Project): ChatRow[] => {
    const rows = rowsOf(project);
    const kept = keptChats(project.dir);

    return kept ? rows.filter((row) => row.archived || kept.has(row.id)) : rows;
  };

  const ghostRow = (project: Project) => ({ id: [AWAY, project.key, PROJECT_CHAT].join(SEPARATOR), agent: '', slug: null, parent: null, title: basename(project.dir), last: '', createdAt: 0, updatedAt: 0, running: false, waiting: false, queued: 0, cwd: project.dir, away: true });

  const listedOf = (found: Project[]): object[] =>
    found.flatMap((project): object[] => {
      const rows = chatsOf(project);
      if (project.ghost && rows.length === 0) {
        return [ghostRow(project)];
      }

      return rows.map(({ id, agent, slug, title, createdAt, updatedAt, archived }) => ({ id: [AWAY, project.key, id].join(SEPARATOR), agent, slug, parent: null, title, last: title, createdAt, updatedAt, running: false, waiting: false, queued: 0, cwd: project.dir, away: true, ...(reach?.present() && !archived && { reachable: true }) }));
    });

  const listed = () => listedOf(others());

  function refresh(): void {
    const rows = listed();
    const snapshot = JSON.stringify(rows);
    if (snapshot === presented) {
      return;
    }
    presented = snapshot;
    if (phones.size === 0) {
      return;
    }
    const text = hears(JSON.stringify(base ?? { kind: 'ai-chats', chats: [] }));
    if (text === null) {
      return;
    }
    [...phones].filter((phone) => phone.paired()).forEach((phone) => phone.hear(text));
  }

  const resolve = (chat: string): { project: Project; id: string } | null => {
    const [, key, id, ...rest] = chat.split(SEPARATOR);
    const project = others().find((each) => each.key === key);

    return project && id && !rest.length && SAFE_ID.test(id) ? { project, id } : null;
  };

  const opened = (chat: string, request: unknown): object | null => {
    const found = resolve(chat);
    const row = found && chatsOf(found.project).find((each) => each.id === found.id);
    const text = row && textOf(inside(found.project.chats, `${found.id}.jsonl`));
    if (!row || text === null || text === undefined) {
      return null;
    }

    return { kind: 'ai-chat', request, chat, agent: row.agent, state: 'idle', items: itemsOf(text), modes: [], mode: null, configs: [] };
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

  const carried = (message: Wire, chat: string, phone: AwayPhone): boolean => {
    const found = resolve(chat);
    const kind = String(message.kind);
    if (!lines || !found || !CARRIED.includes(kind) || !phone.paired() || (kind !== OPENS_LINE && !reach?.present())) {
      return false;
    }
    const { project, id } = found;
    if (kind !== OPENS_LINE && !lines.carries(phone, project.key)) {
      return false;
    }
    lines.send(phone, message, { key: project.key, chat: id, away: chat, listed: () => projects().includes(project.listed) });

    return true;
  };

  const takenBack = (message: Wire, chat: string, phone: AwayPhone): boolean => {
    if (message.kind !== TAKE_BACK || typeof message.cid !== 'string') {
      return false;
    }
    const [, key] = chat.split(SEPARATOR);
    lines ? lines.takeBack(phone, key, message.cid, chat) : phone.tell({ kind: TAKEN_BACK, chat, cid: message.cid });

    return true;
  };

  const unsent = (message: Wire, chat: string, phone: AwayPhone): void => {
    if (message.kind === OPENS_LINE && typeof message.cid === 'string') {
      phone.tell(heldNotice(message.cid, chat));

      return;
    }
    phone.hear(JSON.stringify({ kind: 'message-refused', of: message.kind, ...(typeof message.cid === 'string' && { cid: message.cid }) }));
  };

  const hears = (text: string | null): string | null => {
    if (!text?.includes(LIST_MARK)) {
      return text;
    }

    return attempt(() => {
      const message = JSON.parse(text) as { kind?: string; chats?: object[] };
      if (message.kind !== 'ai-chats') {
        return text;
      }
      base = { ...message, chats: Array.isArray(message.chats) ? message.chats : [] };
      const away = listed();
      presented = JSON.stringify(away);

      return JSON.stringify({ ...message, chats: [...(message.chats ?? []), ...away] });
    }, text);
  };

  const says = (message: Wire, phone: AwayPhone): boolean => {
    phones.add(phone);
    const chat = [message.chat, message.id].find(isAway);
    if (!chat) {
      return false;
    }
    if (takenBack(message, chat, phone) || attempt(() => chat === message.chat && carried(message, chat, phone), false)) {
      return true;
    }

    const answer = attempt(() => ANSWERS[String(message.kind)]?.(chat, message), null);
    answer ? phone.hear(JSON.stringify(answer)) : unsent(message, chat, phone);

    return true;
  };

  const gone = (phone: AwayPhone): void => {
    phones.delete(phone);
    lines?.gone(phone);
  };

  return { hears, says, gone, refresh };
}
