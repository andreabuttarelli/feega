import { readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openTagEnd, offsetOf } from '@feega/live-edit/class-patch';
import { buildIndex, entryOf, factsOf, type ClassEntry, type ClassIndex, type FileFacts } from '@feega/live-edit/class-index';
import { classUsesOf } from '@feega/live-edit/class-uses';
import { inside, liveAtOf, reader } from '@feega/live-edit/live-ask';
import type { ClassTarget } from '@feega/live-edit/class-rule';
import type { ClassesView, ClassInfo } from '../messages';
import { relativeOf, type Watch } from './file-watch';
import { scanProject } from './project-scan';
import { textOf } from './project-text';

const MAX_SITES = 300;
const SAFETY_TTL_MS = 5 * 60_000;
const SAVE_DEBOUNCE_MS = 500;
const READ_CONCURRENCY = 32;

const byFileOf = new WeakMap<ClassIndex, Map<string, ClassEntry[]>>();

function indexByFile(index: ClassIndex): Map<string, ClassEntry[]> {
  const byFile = new Map<string, ClassEntry[]>();
  for (const entry of index.values()) {
    const files = new Set(entry.uses.map((u) => u.file));
    for (const file of files) {
      let list = byFile.get(file);
      if (!list) {
        list = [];
        byFile.set(file, list);
      }
      list.push(entry);
    }
  }

  return byFile;
}

async function runBounded<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const item = items[cursor++];
      await work(item);
    }
  };
  const count = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: count }, worker));
}

type Seen = { mtime: number; facts: FileFacts };

type Options = { now?: () => number; watch?: Watch; factsFile?: string };

const FACTS_VERSION = 1;

type Stored = { v: number; files: Record<string, Seen> };

const isSeen = (one: unknown): one is Seen => {
  const seen = one as Partial<Seen> | null;

  return typeof seen?.mtime === 'number' && Array.isArray(seen.facts?.rules) && Array.isArray(seen.facts?.uses);
};

async function loadFacts(file: string): Promise<Map<string, Seen>> {
  try {
    const stored = JSON.parse(await readFile(file, 'utf8')) as Stored;

    return stored.v === FACTS_VERSION ? new Map(Object.entries(stored.files).filter(([, one]) => isSeen(one))) : new Map();
  } catch {
    return new Map();
  }
}

async function saveFacts(file: string, seen: Map<string, Seen>): Promise<void> {
  const temp = `${file}.tmp`;
  const stored: Stored = { v: FACTS_VERSION, files: Object.fromEntries(seen) };
  await writeFile(temp, JSON.stringify(stored)).then(() => rename(temp, file)).catch(() => undefined);
}

export function classIndex(root: string, { now = Date.now, watch, factsFile }: Options = {}) {
  const seen = new Map<string, Seen>();
  let loaded = factsFile === undefined;
  let built: Promise<ClassIndex> | null = null;
  let builtAt = 0;
  let reads = 0;
  let watching: { dispose: () => void } | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;

  const scheduleSave = () => {
    if (!factsFile) {
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = undefined;
      void saveFacts(factsFile, seen);
    }, SAVE_DEBOUNCE_MS);
    saveTimer.unref?.();
  };

  const invalidate = () => {
    built = null;
  };

  async function refresh(): Promise<ClassIndex> {
    if (!loaded) {
      loaded = true;
      (await loadFacts(factsFile!)).forEach((one, name) => seen.set(name, one));
    }
    const readsBefore = reads;
    const { sheets, sources } = await scanProject(root, Infinity);
    const names = new Set([...sheets, ...sources].map((full) => relativeOf(root, full)));
    for (const name of [...seen.keys()]) {
      if (!names.has(name)) {
        seen.delete(name);
      }
    }
    await runBounded([...names], READ_CONCURRENCY, async (name) => {
      const mtime = (await stat(join(root, name)).catch(() => null))?.mtimeMs ?? 0;
      if (seen.get(name)?.mtime === mtime) {
        return;
      }
      reads++;
      const text = await textOf(join(root, name));
      seen.set(name, { mtime, facts: factsOf(name, text) });
    });
    if (reads > readsBefore) {
      scheduleSave();
    }

    const index = buildIndex(new Map([...seen].map(([name, { facts }]) => [name, facts])));
    byFileOf.set(index, indexByFile(index));

    return index;
  }

  return {
    snapshot: () => {
      watching ??= watch?.(root, invalidate) ?? null;
      if (!built || now() - builtAt > SAFETY_TTL_MS) {
        builtAt = now();
        built = refresh();
      }
      return built;
    },
    names: async (): Promise<Set<string>> => {
      await (built ??= refresh());

      return new Set([...seen.values()].flatMap(({ facts }) => [...facts.rules.map((rule) => rule.name), ...facts.uses.map((use) => use.name)]));
    },
    invalidate,
    dispose: () => {
      watching?.dispose();
      watching = null;
      clearTimeout(saveTimer);
      saveTimer = undefined;
    },
    reads: () => reads
  };
}

export type ClassStore = ReturnType<typeof classIndex>;

export function infoOf(entry: ClassEntry): ClassInfo {
  return { ...entry, uses: entry.uses.slice(0, MAX_SITES), elements: entry.uses.length, files: new Set(entry.uses.map((u) => u.file)).size };
}

const EMPTY: Omit<ClassesView, 'at'> = { element: [], inFile: [], dynamic: false };

async function fileTextAt(root: string, file: string, line: number, col: number): Promise<string | null> {
  const text = await reader(root)(file);
  const start = text === null ? -1 : offsetOf(text, { file, line, col });
  const end = start < 0 || text![start] !== '<' ? -1 : openTagEnd(text!, start);
  return end < 0 ? null : text;
}

export async function classesAt(root: string, index: ClassIndex, at: string): Promise<ClassesView> {
  const live = liveAtOf(at);
  const tag = live && inside(root, live.file) ? await fileTextAt(root, live.file, live.line, live.col) : null;
  if (!live || !tag) {
    return { at, ...EMPTY };
  }
  const uses = classUsesOf(live.file, tag);
  const own = uses.filter((u) => u.line === live.line && u.col === live.col);
  const element = own.map((u) => entryOf(index, u, live.file)).filter((e): e is ClassEntry => e !== undefined);
  const byFile = byFileOf.get(index);
  const inFile = byFile ? (byFile.get(live.file) ?? []) : [...index.values()].filter((e) => e.uses.some((u) => u.file === live.file));
  return { at, element: [...new Set(element)].map(infoOf), inFile: inFile.map(infoOf), dynamic: own.some((u) => u.dynamic) };
}

export function classOf(index: ClassIndex, target: ClassTarget): ClassInfo | undefined {
  const entry = [...index.values()].find((e) => e.name === target.name && e.rules.some((r) => r.file === target.file));
  return entry && infoOf(entry);
}

const READY_MS = 1500;

async function within<T>(wait: Promise<T>, waitMs: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), waitMs)));

  return Promise.race([wait, late]).finally(() => clearTimeout(timer));
}

export async function plainUses(store: Pick<ClassStore, 'snapshot'>, name: string, waitMs = READY_MS): Promise<number | null> {
  const index = await within(store.snapshot(), waitMs);

  return index?.get(name)?.uses.length ?? null;
}

export const knownNames = (store: Pick<ClassStore, 'names'>, waitMs = READY_MS) => within(store.names(), waitMs);
