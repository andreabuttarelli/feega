import { existsSync, readdirSync, readFileSync, realpathSync, statSync, type Dirent } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ChatMeta } from '../ai/ai-chat';
import { ItemKind, type Item } from '../ai/transcript';
import { writeAtomic } from '../settings-safe/atomic-write';

const DIR = '.feega/chats';
const INDEX_FILE = 'index.json';
const SELF_IGNORE = '*\n';
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const SNIPPET_SIDE = 60;
const ELLIPSIS = '…';
const SKIP_DIRS = new Set(['.git', '.feega', 'node_modules', '.svelte-kit', '.next', '.nuxt', '.astro', 'dist', 'build', 'coverage', '.turbo', '.cache']);

export enum ArchiveReason {
  Cap = 'cap',
  Person = 'person'
}

export type ChatRow = ChatMeta & { archived: boolean; archiveReason?: ArchiveReason };

export type ChatDirs = { primary: string; legacy: string[] };

const realOf = (path: string): string | null => {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
};

const chatsIn = (base: string): string | null => {
  const baseReal = realOf(base);
  if (!baseReal) {
    return null;
  }
  const path = join(base, DIR);

  return realOf(path) === join(baseReal, DIR) ? path : null;
};

const legacyDirs = (root: string): string[] => {
  const found: string[] = [];
  const walk = (base: string): void => {
    let entries: Dirent[];
    try {
      entries = readdirSync(base, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || SKIP_DIRS.has(entry.name)) {
        continue;
      }
      const path = join(base, entry.name);
      const chats = chatsIn(path);
      if (chats) {
        found.push(chats);
      }
      walk(path);
    }
  };
  walk(root);

  return found;
};

export const chatsDirOf = (root: string): string => join(root, DIR);

export const chatDirsOf = (root: string): ChatDirs => ({ primary: chatsDirOf(root), legacy: legacyDirs(root) });

export const mergeChatRows = (primary: Record<string, ChatRow> | undefined, legacy: readonly Record<string, ChatRow>[]): Record<string, ChatRow> => {
  const merged = new Map<string, ChatRow>();
  for (const rows of legacy) {
    for (const row of Object.values(rows)) {
      if (!SAFE_ID.test(row.id)) {
        continue;
      }
      const before = merged.get(row.id);
      if (!before || row.updatedAt > before.updatedAt) {
        merged.set(row.id, row);
      }
    }
  }
  for (const row of Object.values(primary ?? {})) {
    if (SAFE_ID.test(row.id)) {
      merged.set(row.id, row);
    }
  }

  return Object.fromEntries(merged);
};

const readIndexSync = (dir: string): Record<string, ChatRow> => {
  try {
    return JSON.parse(readFileSync(join(dir, INDEX_FILE), 'utf8')) as Record<string, ChatRow>;
  } catch {
    return {};
  }
};

export const isPersonArchived = (row: Partial<Pick<ChatRow, 'archived' | 'archiveReason'>>): boolean => row.archived === true && row.archiveReason !== ArchiveReason.Cap;

type ArchiveChange = { archived: boolean; archiveReason?: ArchiveReason };

type AuthorRow = { author?: unknown };

const liveAuthors = new Map<string, string>();

export const rememberAuthors = (metas: readonly { id: string; author?: string }[]): void => {
  for (const meta of metas) {
    if (meta.author) {
      liveAuthors.set(meta.id, meta.author);
    }
  }
};

export function chatAuthorReader(root: () => string | undefined): (chat: string) => string | undefined {
  let cached: { root: string; dirs: string[]; stamp: string; authors: Map<string, string> } | null = null;

  return (chat) => {
    const live = liveAuthors.get(chat);
    if (live) {
      return live;
    }
    const dir = root();
    if (!dir) {
      return undefined;
    }
    const dirs = cached?.root === dir ? cached.dirs : [chatsDirOf(dir), ...legacyDirs(dir)];
    const stamp = dirs
      .map((each) => {
        try {
          const found = statSync(join(each, INDEX_FILE));

          return `${each}:${found.mtimeMs}:${found.size}`;
        } catch {
          return `${each}:`;
        }
      })
      .join('|');
    if (cached?.root !== dir || cached.stamp !== stamp) {
      const [primary = '', ...legacy] = dirs;
      const rows = mergeChatRows(readIndexSync(primary), legacy.map(readIndexSync)) as Record<string, AuthorRow>;
      const authors = new Map(Object.entries(rows).flatMap(([id, row]) => (typeof row?.author === 'string' && row.author ? [[id, row.author] as const] : [])));
      cached = { root: dir, dirs, stamp, authors };
    }

    return cached.authors.get(chat);
  };
}

export type Hit = { id: string; title: string; archived: boolean; file: string; line: number; snippet: string };

const textsOf = (item: Item): string[] => {
  switch (item.kind) {
    case ItemKind.User:
    case ItemKind.Agent:
    case ItemKind.Error:
    case ItemKind.Note:
    case ItemKind.Peer:
      return [item.text];
    case ItemKind.Tool:
      return [item.tool.title, ...item.tool.diffs.map((diff) => diff.path)];
    case ItemKind.Plan:
      return item.entries.map((entry) => entry.content);
    case ItemKind.Permission:
      return [item.tool.title];
    case ItemKind.Thought:
      return [];
  }
};

function snippetOf(text: string, at: number, length: number): string {
  const from = Math.max(0, at - SNIPPET_SIDE);
  const to = Math.min(text.length, at + length + SNIPPET_SIDE);

  return `${from > 0 ? ELLIPSIS : ''}${text.slice(from, to).replace(/\s+/g, ' ')}${to < text.length ? ELLIPSIS : ''}`;
}

function firstMatch(item: Item, wanted: string): string | null {
  for (const text of textsOf(item)) {
    const at = text.toLowerCase().indexOf(wanted);
    if (at >= 0) {
      return snippetOf(text, at, wanted.length);
    }
  }

  return null;
}

export function chatFiles(root: string, keeper?: string) {
  let line: Promise<unknown> = Promise.resolve();

  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = line.then(work);
    line = run.catch(() => undefined);

    return run;
  };

  const safe = (id: string): string => {
    if (!SAFE_ID.test(id)) {
      throw new Error(`Invalid chat id: ${id}`);
    }

    return id;
  };

  const primary = chatsDirOf(root);
  let knownLegacy: string[] | null = null;
  const legacy = (): string[] => (knownLegacy ??= legacyDirs(root));

  const transcriptIn = (dir: string, id: string): string => join(dir, `${safe(id)}.jsonl`);

  const pathOf = (id: string): string => {
    const own = transcriptIn(primary, id);
    if (existsSync(own)) {
      return own;
    }
    for (const dir of legacy()) {
      const path = transcriptIn(dir, id);
      if (existsSync(path)) {
        return path;
      }
    }

    return own;
  };

  const indexIn = async (dir: string): Promise<Record<string, ChatRow>> => {
    try {
      return JSON.parse(await readFile(join(dir, INDEX_FILE), 'utf8')) as Record<string, ChatRow>;
    } catch {
      return {};
    }
  };

  const index = async (): Promise<Record<string, ChatRow>> => mergeChatRows(await indexIn(primary), await Promise.all(legacy().map(indexIn)));

  async function read(id: string): Promise<Item[]> {
    let text = await readFile(transcriptIn(primary, id), 'utf8').catch(() => null);
    if (text === null) {
      for (const dir of legacy()) {
        text = await readFile(transcriptIn(dir, id), 'utf8').catch(() => null);
        if (text !== null) {
          break;
        }
      }
    }

    return (text ?? '').split('\n').flatMap((each) => (each ? [JSON.parse(each) as Item] : []));
  }

  async function writeTranscript(id: string, items: Item[]): Promise<void> {
    await writeAtomic(join(primary, '.gitignore'), SELF_IGNORE);
    await writeAtomic(transcriptIn(primary, id), items.map((item) => `${JSON.stringify(item)}\n`).join(''));
  }

  const archiveOf = (row: ChatRow | undefined, change: ArchiveChange | null): ArchiveChange => {
    if (change) {
      return change;
    }

    return { archived: row?.archived ?? false, ...(row?.archiveReason && { archiveReason: row.archiveReason }) };
  };

  const remember = async (metas: ChatMeta[], change: ArchiveChange | null): Promise<void> => {
    const rows = await indexIn(primary);
    for (const meta of metas) {
      const archive = archiveOf(rows[meta.id], change);
      const row: ChatRow = { ...rows[meta.id], ...meta, ...archive };
      if (!archive.archived) {
        delete row.archiveReason;
      }
      rows[meta.id] = row;
    }
    await writeAtomic(join(primary, INDEX_FILE), `${JSON.stringify(rows, null, 2)}\n`);
  };

  const save = (meta: ChatMeta, items: Item[]): Promise<void> => {
    rememberAuthors([meta]);

    return serial(async () => {
      safe(meta.id);
      if (items.length === 0 && !(meta.id in (await index()))) {
        await remember([meta], null);
        return;
      }
      await writeTranscript(meta.id, items);
      await remember([meta], null);
    });
  };

  const shelve = (metas: ChatMeta[], items: Record<string, Item[]> = {}, reason: ArchiveReason = ArchiveReason.Cap): Promise<void> => {
    rememberAuthors(metas);

    return serial(async () => {
      for (const meta of metas) {
        safe(meta.id);
        if (items[meta.id]) {
          await writeTranscript(meta.id, items[meta.id]);
        }
      }
      await remember(metas, { archived: true, archiveReason: reason });
    });
  };

  const archive = (meta: ChatMeta, archived: boolean, items?: Item[]): Promise<void> => {
    rememberAuthors([meta]);

    return serial(async () => {
      safe(meta.id);
      if (items) {
        await writeTranscript(meta.id, items);
      }
      await remember([meta], archived ? { archived: true, archiveReason: ArchiveReason.Person } : { archived: false });
    });
  };

  async function search(query: string, limit: number, from?: string): Promise<Hit[]> {
    const wanted = query.trim().toLowerCase();
    if (!wanted) {
      return [];
    }

    const all = await index();
    if (keeper !== undefined && (from === undefined || !Object.hasOwn(all, from))) {
      return [];
    }
    const owner = from === undefined ? undefined : (all[from]?.author ?? keeper);
    const rows = Object.values(all)
      .filter((row) => owner === undefined || (row.author ?? keeper) === owner)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const hits: Hit[] = [];
    for (const row of rows) {
      const items = await read(row.id);
      for (const [at, item] of items.entries()) {
        const snippet = firstMatch(item, wanted);
        if (snippet === null) {
          continue;
        }
        hits.push({ id: row.id, title: row.title, archived: row.archived, file: pathOf(row.id), line: at + 1, snippet });
        break;
      }
      if (hits.length >= limit) {
        return hits;
      }
    }

    return hits;
  }

  return { save, shelve, archive, read, index, search, pathOf };
}

export type ChatFiles = ReturnType<typeof chatFiles>;

export function chatFilesOf(root: () => string, keeper?: string): ChatFiles {
  const at = new Map<string, ChatFiles>();
  const here = (): ChatFiles => {
    const found = at.get(root()) ?? chatFiles(root(), keeper);
    at.set(root(), found);

    return found;
  };

  return { save: (meta, items) => here().save(meta, items), shelve: (metas, items) => here().shelve(metas, items), archive: (meta, archived, items) => here().archive(meta, archived, items), read: (id) => here().read(id), index: () => here().index(), search: (query, limit, from) => here().search(query, limit, from), pathOf: (id) => here().pathOf(id) };
}
