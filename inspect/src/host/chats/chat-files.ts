import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { lookForChat } from '../../../../packages/faces/src';
import type { ChatMeta } from '../ai/ai-chat';
import { ItemKind, type Item } from '../ai/transcript';
import { writeAtomic } from '../settings-safe/atomic-write';

const DIR = '.feega/chats';
const INDEX_FILE = 'index.json';
const SELF_IGNORE = '*\n';
const SAFE_ID = /^[A-Za-z0-9_-]+$/;
const SNIPPET_SIDE = 60;
const ELLIPSIS = '…';

export enum ArchiveReason {
  Cap = 'cap',
  Person = 'person'
}

export type ChatRow = ChatMeta & { archived: boolean; archiveReason?: ArchiveReason; deleted?: true };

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
  let cached: { path: string; stamp: string; authors: Map<string, string> } | null = null;

  return (chat) => {
    const live = liveAuthors.get(chat);
    if (live) {
      return live;
    }
    const dir = root();
    if (!dir) {
      return undefined;
    }
    const path = join(dir, DIR, INDEX_FILE);
    let stamp: string;
    try {
      const found = statSync(path);
      stamp = `${found.mtimeMs}:${found.size}`;
    } catch {
      return undefined;
    }
    if (cached?.path !== path || cached.stamp !== stamp) {
      const rows = JSON.parse(readFileSync(path, 'utf8')) as Record<string, AuthorRow>;
      const authors = new Map(Object.entries(rows).flatMap(([id, row]) => (typeof row?.author === 'string' && row.author ? [[id, row.author] as const] : [])));
      cached = { path, stamp, authors };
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

type OlderHome = () => string | null;

const noOlderHome: OlderHome = () => null;

export function chatFiles(root: string, keeper?: string, older: OlderHome = noOlderHome) {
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

  const transcriptIn = (home: string, id: string): string => join(home, DIR, `${safe(id)}.jsonl`);

  const pathOf = (id: string): string => {
    const own = transcriptIn(root, id);
    const home = older();

    return home !== null && !existsSync(own) && existsSync(transcriptIn(home, id)) ? transcriptIn(home, id) : own;
  };

  const indexIn = async (home: string): Promise<Record<string, ChatRow>> => {
    try {
      return JSON.parse(await readFile(join(home, DIR, INDEX_FILE), 'utf8')) as Record<string, ChatRow>;
    } catch {
      return {};
    }
  };

  const index = async (): Promise<Record<string, ChatRow>> => {
    const home = older();

    const rows = { ...(home !== null && (await indexIn(home))), ...(await indexIn(root)) };

    return Object.fromEntries(Object.entries(rows).filter(([, row]) => !row.deleted));
  };

  async function read(id: string): Promise<Item[]> {
    const text = await readFile(pathOf(id), 'utf8').catch(() => '');

    return text.split('\n').flatMap((each) => (each ? [JSON.parse(each) as Item] : []));
  }

  const keepOutOfGit = (): Promise<void> => writeAtomic(join(root, DIR, '.gitignore'), SELF_IGNORE);

  async function writeTranscript(id: string, items: Item[]): Promise<void> {
    await keepOutOfGit();
    await writeAtomic(transcriptIn(root, id), items.map((item) => `${JSON.stringify(item)}\n`).join(''));
  }

  const archiveOf = (row: ChatRow | undefined, change: ArchiveChange | null): ArchiveChange => {
    if (change) {
      return change;
    }

    return { archived: row?.archived ?? false, ...(row?.archiveReason && { archiveReason: row.archiveReason }) };
  };

  const remember = async (metas: ChatMeta[], change: ArchiveChange | null): Promise<void> => {
    const rows = await indexIn(root);
    for (const meta of metas) {
      const archive = archiveOf(rows[meta.id], change);
      const row: ChatRow = { ...rows[meta.id], ...meta, ...archive };
      if (!archive.archived) {
        delete row.archiveReason;
      }
      rows[meta.id] = row;
    }
    for (const row of Object.values(rows)) {
      row.face ??= lookForChat(row.id);
    }
    await writeIndex(rows);
  };

  const writeIndex = async (rows: Record<string, ChatRow>): Promise<void> => {
    await keepOutOfGit();
    await writeAtomic(join(root, DIR, INDEX_FILE), `${JSON.stringify(rows, null, 2)}\n`);
  };

  const forget = (id: string): Promise<void> =>
    serial(async () => {
      const row = (await index())[id];
      row && (await writeIndex({ ...(await indexIn(root)), [id]: { ...row, deleted: true } }));
    });

  const note = (metas: ChatMeta[]): Promise<void> => serial(async () => remember(metas, null));

  const save = (meta: ChatMeta, items: Item[]): Promise<void> => {
    rememberAuthors([meta]);

    return serial(async () => {
      safe(meta.id);
      if (items.length === 0 && !(meta.id in (await indexIn(root)))) {
        await remember([meta], null);
        return;
      }
      await writeTranscript(meta.id, items);
      await remember([meta], null);
    });
  };

  const adopt = (metas: ChatMeta[], items: Record<string, Item[]>): Promise<void> =>
    serial(async () => {
      const rows = await indexIn(root);
      const missing = metas.filter((meta) => !Object.hasOwn(rows, meta.id));
      if (missing.length === 0 && Object.values(rows).every((row) => row.face)) {
        return;
      }
      for (const meta of missing) {
        await writeTranscript(meta.id, items[meta.id] ?? []);
      }
      await remember(missing, null);
    });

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

  return { save, note, adopt, shelve, archive, forget, read, index, search, pathOf };
}

export type ChatFiles = ReturnType<typeof chatFiles>;

export function chatFilesOf(root: () => string, keeper?: string, older?: OlderHome): ChatFiles {
  const at = new Map<string, ChatFiles>();
  const here = (): ChatFiles => {
    const found = at.get(root()) ?? chatFiles(root(), keeper, older);
    at.set(root(), found);

    return found;
  };

  return { save: (meta, items) => here().save(meta, items), note: (metas) => here().note(metas), adopt: (metas, items) => here().adopt(metas, items), shelve: (metas, items) => here().shelve(metas, items), archive: (meta, archived, items) => here().archive(meta, archived, items), forget: (id) => here().forget(id), read: (id) => here().read(id), index: () => here().index(), search: (query, limit, from) => here().search(query, limit, from), pathOf: (id) => here().pathOf(id) };
}
