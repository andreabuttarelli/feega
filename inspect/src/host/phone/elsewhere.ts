import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { freeFolder } from '../ai/free-folder';
import { isPersonArchived, type ChatRow } from '../chats/chat-files';
import { chatsProject, indexReader, projectKey } from '../chats/all-chats';
import { awayLines, heldNotice, type AwayPhone, type Reach } from '../peer/away-lines';
import type { Sidebar, SidebarState } from '../peer/desk-lines';
import { identifyRows } from '../chats/row-identity';
import { desktopSettingsText, recentsOf } from '../home/recents';
import { stateDirFor } from '../state-dir';
import type { Wire } from './phone-standing';

export { projectKey };

const AWAY = 'away';
const SEPARATOR = ':';
const CHATS_SENT = 1000;
const IMAGES_DIR = 'chat-images';
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const LIST_MARK = '"ai-chats"';
const HASH = /^[0-9a-f]{64}$/;
const OPENS_LINE = 'ai-send';
const TAKE_BACK = 'phone-take-back';
const TAKEN_BACK = 'phone-taken-back';
const CARRIED = [OPENS_LINE, 'ai-open', 'ai-image-get', 'ai-cancel', 'ai-answer', 'ai-queue-edit', 'ai-queue-remove', 'ai-mode', 'ai-config', 'ai-retry'];
const EXTENSIONS: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

export const LOOK_AGAIN_MS = 30_000;
export const SIDEBAR_RELIST_MS = 300;

export type ElsewhereDeps = { projects: () => string[]; current: string; images?: (dir: string) => string; reach?: Reach; retry?: number[]; settle?: () => Promise<unknown>; sidebar?: { now: () => Sidebar | null; changed: (listener: () => void) => () => void }; home?: string | null };

export type Elsewhere = {
  authorOf: (chat: string) => string | undefined;
  hears: (text: string | null) => string | null;
  says: (message: Wire, phone: AwayPhone) => boolean;
  gone: (phone: AwayPhone) => void;
};

type Project = { dir: string; listed: string; chats: string; key: string };

export const desktopProjects = (env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, home: string = homedir()): string[] => recentsOf(desktopSettingsText(platform, env, home)).map((recent) => recent.dir);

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
  const found = chatsProject(dir);

  return found ? { ...found, listed: dir } : null;
};

const chatIn = (away: string): string => away.split(SEPARATOR).at(-1)!;

const newestOfEach = <T extends { id: string; updatedAt: number }>(rows: T[]): T[] => {
  const newest = new Map<string, T>();
  for (const row of rows) {
    const chat = chatIn(row.id);
    const known = newest.get(chat);
    if (!known || row.updatedAt > known.updatedAt) {
      newest.set(chat, row);
    }
  }

  return [...newest.values()];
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

const blank = (request: unknown, chat: string, agent: string) => ({ kind: 'ai-chat', request, chat, agent, state: 'idle', items: [], modes: [], mode: null, configs: [] });

const isAway = (value: unknown): value is string => typeof value === 'string' && value.startsWith(`${AWAY}${SEPARATOR}`);

export function elsewhere({ projects, current, images = (dir) => join(stateDirFor(dir), IMAGES_DIR), reach, retry, settle, sidebar, home = homedir() }: ElsewhereDeps): Elsewhere {
  const rowsOf = indexReader();
  const lines = reach && awayLines(reach, retry);

  const known = new Map<string, Project>();
  const phones = new Set<AwayPhone>();
  let looking: ReturnType<typeof setInterval> | undefined;
  let sidebarOff: (() => void) | undefined;
  let sidebarTimer: ReturnType<typeof setTimeout> | undefined;
  let sidebarAt: number | null = null;

  const lastSeen = (dir: string): Project | null => (real(dir) === null ? (known.get(dir) ?? null) : null);

  const freeDir = (): string | null => (home === null ? null : real(freeFolder(home)));

  const folders = (): string[] => [...new Set([...projects(), ...(home === null ? [] : [freeFolder(home)])])];

  const others = (): Project[] => {
    const own = real(current);
    const found = folders().flatMap((dir) => projectAt(dir) ?? lastSeen(dir) ?? []);
    found.forEach((project) => known.set(project.listed, project));

    return found.filter((project) => project.dir !== own);
  };

  const readable = () =>
    others()
      .flatMap(({ dir }) => real(dir) ?? [])
      .join('\n');

  let seen = '';

  const relistPhones = () => {
    sidebarAt = Date.now();
    [...phones].filter((phone) => phone.paired()).forEach((phone) => phone.relist());
  };

  const sidebarChanged = () => {
    if (sidebarTimer) {
      return;
    }
    const wait = sidebarAt === null ? 0 : SIDEBAR_RELIST_MS - (Date.now() - sidebarAt);
    if (wait <= 0) {
      relistPhones();
      return;
    }
    sidebarTimer = setTimeout(() => {
      sidebarTimer = undefined;
      relistPhones();
    }, wait);
    sidebarTimer.unref?.();
  };

  const unwatch = (phone: AwayPhone) => {
    phones.delete(phone);
    if (phones.size > 0) {
      return;
    }
    clearInterval(looking);
    looking = undefined;
    sidebarOff?.();
    sidebarOff = undefined;
    clearTimeout(sidebarTimer);
    sidebarTimer = undefined;
    sidebarAt = null;
  };

  const lookAgain = async () => {
    await settle?.();
    [...phones].filter((phone) => !phone.paired()).forEach(unwatch);
    const now = readable();
    if (now === seen) {
      return;
    }
    seen = now;
    phones.forEach((phone) => phone.relist());
  };

  const watch = (phone: AwayPhone) => {
    phones.add(phone);
    if (looking) {
      return;
    }
    seen = readable();
    looking = setInterval(() => void lookAgain().catch(() => undefined), LOOK_AGAIN_MS);
    looking.unref();
    sidebarOff = sidebar?.changed(sidebarChanged);
  };

  const chatsOf = (project: Project): ChatRow[] => rowsOf(project).filter((row) => !isPersonArchived(row));

  const namesOf = (project: Project) => identifyRows(rowsOf(project));

  const awayOf = (project: Project, row: ChatRow, state: SidebarState | undefined, shown: Pick<Sidebar['empty'][number], 'agent' | 'face'> & { title?: string; last?: string } = { agent: row.agent, face: null }) => {
    const free = row.free === true;
    const identity = namesOf(project).get(row.id);
    const name = identity?.name;
    const look = shown.face ?? identity?.face ?? row.face ?? null;

    return { id: [AWAY, project.key, row.id].join(SEPARATOR), agent: shown.agent, slug: row.slug, parent: null, title: shown.title ?? row.title, last: shown.last ?? row.title, createdAt: row.createdAt, updatedAt: row.updatedAt, running: state === 'working', waiting: state === 'waiting', queued: 0, cwd: free ? (row.cwd ?? project.dir) : project.dir, ...(free && { free: true as const }), ...(look !== null && { face: look }), ...(name && { name }), ...(row.named && { named: true as const }), away: true, ...(reach?.present() && !isPersonArchived(row) && { reachable: true }) };
  };

  const emptyAway = (project: Project, item: Sidebar['empty'][number], state: SidebarState | undefined) => {
    const row = rowsOf(project).find((each) => each.id === item.chat);
    if (row) {
      return awayOf(project, row, state, { title: '', last: '', agent: item.agent, face: item.face });
    }
    const identity = identifyRows([...rowsOf(project), { id: item.chat, title: '', createdAt: Number.MAX_SAFE_INTEGER }]).get(item.chat)!;

    return { id: [AWAY, project.key, item.chat].join(SEPARATOR), agent: item.agent, slug: null, parent: null, title: '', last: '', createdAt: 0, updatedAt: 0, running: state === 'working', waiting: state === 'waiting', queued: 0, cwd: project.dir, ...(project.dir === freeDir() && { free: true as const }), face: item.face ?? identity.face, name: identity.name, away: true, ...(reach?.present() && { reachable: true }) };
  };

  const unkept = (told: Set<unknown>) => {
    const own = projectAt(current);

    return own
      ? chatsOf(own)
          .filter((row) => row.title.trim() !== '' && !told.has(row.id))
          .map((row) => {
            const { away: _away, reachable: _reachable, ...here } = awayOf(own, row, sidebar?.now()?.states[row.id]);

            return { ...here, id: row.id };
          })
      : [];
  };

  const listed = () => {
    const side = sidebar?.now();
    const states = side?.states ?? {};
    const projectsNow = others();
    const regular = newestOfEach(
      projectsNow.flatMap((project) =>
        chatsOf(project)
          .filter((row) => row.title.trim() !== '')
          .map((row) => awayOf(project, row, states[row.id]))
      )
    )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, CHATS_SENT);
    const byKey = new Map(projectsNow.map((project) => [project.key, project]));
    const told = new Set(regular.map((row) => chatIn(row.id)));
    const empties = (side?.empty ?? []).flatMap((item) => {
      const project = byKey.get(item.project);

      return project && !told.has(item.chat) ? [emptyAway(project, item, states[item.chat])] : [];
    });

    return [...regular, ...empties];
  };

  const resolve = (chat: string): { project: Project; id: string } | null => {
    const [, key, id, ...rest] = chat.split(SEPARATOR);
    const project = others().find((each) => each.key === key);

    return project && id && !rest.length && SAFE_ID.test(id) ? { project, id } : null;
  };

  const opened = (chat: string, request: unknown): object | null => {
    const found = resolve(chat);
    const row = found && chatsOf(found.project).find((each) => each.id === found.id);
    const empty = found && !row ? sidebar?.now()?.empty.find((each) => each.chat === found.id && each.project === found.project.key) : undefined;
    if (empty) {
      return blank(request, chat, empty.agent);
    }
    if (!found || !row) {
      return null;
    }
    const path = inside(found.project.chats, `${found.id}.jsonl`);
    const text = textOf(path);
    if (text === null) {
      return existsSync(join(found.project.chats, `${found.id}.jsonl`)) ? null : blank(request, chat, row.agent);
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
    lines.send(phone, message, { key: project.key, chat: id, away: chat, listed: () => folders().includes(project.listed) });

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
    const deliverable = !lines || resolve(chat) !== null;
    if (message.kind === OPENS_LINE && typeof message.cid === 'string' && deliverable) {
      phone.tell(heldNotice(message.cid, chat));

      return;
    }
    phone.hear(JSON.stringify({ kind: 'message-refused', of: message.kind, ...(typeof message.cid === 'string' && { cid: message.cid }) }));
  };

  return {
    authorOf: (chat) => {
      const found = resolve(chat);

      return found ? rowsOf(found.project).find((each) => each.id === found.id)?.author : undefined;
    },
    gone: (phone) => {
      unwatch(phone);
      lines?.gone(phone);
    },
    hears: (text) => {
      if (!text?.includes(LIST_MARK)) {
        return text;
      }

      return attempt(() => {
        const message = JSON.parse(text) as { kind?: string; chats?: { id?: string }[] };
        if (message.kind !== 'ai-chats') {
          return text;
        }
        const here = message.chats ?? [];
        const ids = new Set(here.map((chat) => chat.id));
        const side = sidebar?.now() ?? null;
        const mine = unkept(ids);
        mine.forEach((row) => ids.add(row.id));

        return JSON.stringify({ ...message, ...(side && { rail: side.rail }), chats: [...here, ...mine, ...listed().filter((row) => !ids.has(chatIn(row.id)))] });
      }, text);
    },
    says: (message, phone) => {
      attempt(() => watch(phone), undefined);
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
    }
  };
}
