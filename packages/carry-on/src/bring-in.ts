import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Keep } from './choice';
import { Output, type Git } from './git';
import { mergeJson } from './json-merge';
import { isSafePath } from './wire';

export { Keep };

export enum Do {
  Write = 'write',
  Remove = 'remove',
  Merge = 'merge',
  Side = 'side',
  Keep = 'keep'
}

export type Item = { path: string; do: Do; target: string | null; mode: string; blob: string | null; text: string | null };

export type BringAsk = { git: Git; cwd: string; base: string; incoming: string; from: string; nowMs: number };

export type BroughtIn = { items: Item[]; undoRef: string | null };

export type Undone = { restored: string[]; changedSince: string[] };

const UNDO_REF_PREFIX = 'refs/feega/undo/';
const UNDO_INDEX_FILE = 'feega-undo-index';
const RECORD_FILE = '.feega-undo/record.json';
const RECORD_MESSAGE = 'Feega undo record';
const REGULAR_MODES = new Set(['100644', '100755']);
const EXECUTABLE_BITS = 0o111;
const IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'carry-on@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'carry-on@feega.app' };
const JOINABLE = /^\.feega\/(boards|flows)\/.+\.json$/;
const BOARD_FILE = /^(\.feega\/boards\/)([^/]+)\/(.+)$/;
const MARK = 'from-';

type Entry = { path: string; mode: string; before: string | null; after: string | null };

type UndoNote = { after: { [path: string]: string | null } };

const NO_OBJECT = /^0+$/;

const idOf = (sha: string): string | null => (NO_OBJECT.test(sha) ? null : sha);

const slugOf = (label: string): string => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const blobIdOf = (bytes: Buffer): string => createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');

async function entriesOf({ git, base, incoming }: BringAsk): Promise<Entry[]> {
  const raw = await git(['diff-tree', '-r', '-z', '--raw', '--no-renames', '--no-abbrev', base, incoming]);
  const parts = raw.split('\0').filter(Boolean);
  const entries: Entry[] = [];

  for (let at = 0; at + 1 < parts.length; at += 2) {
    const [before, after, ...rest] = parts[at].slice(1).split(' ');
    const [oldMode, newMode] = [before, after];
    const [oldSha, newSha] = rest;
    const mode = idOf(newSha) ? newMode : oldMode;
    const path = parts[at + 1];
    if (REGULAR_MODES.has(mode) && isSafePath(path)) {
      entries.push({ path, mode, before: idOf(oldSha), after: idOf(newSha) });
    }
  }

  return entries;
}

async function workingIds({ git, cwd }: { git: Git; cwd: string }, paths: string[]): Promise<Map<string, string | null>> {
  const present = paths.filter((path) => existsSync(join(cwd, path)) && lstatSync(join(cwd, path)).isFile());
  const ids = new Map<string, string | null>(paths.map((path) => [path, null]));
  if (present.length === 0) {
    return ids;
  }

  const lines = (await git(['hash-object', '--stdin-paths'], { input: present.join('\n') })).split('\n').filter(Boolean);
  present.forEach((path, at) => ids.set(path, lines[at]));

  return ids;
}

const textOf = async (git: Git, sha: string | null): Promise<string | null> => (sha ? Buffer.from(await git(['cat-file', 'blob', sha], { output: Output.Base64 }), 'base64').toString('utf8') : null);

const parsed = (text: string | null): unknown => (text === null ? undefined : JSON.parse(text));

async function joined(ask: BringAsk, entry: Entry): Promise<string | null> {
  if (!JOINABLE.test(entry.path)) {
    return null;
  }

  try {
    const [base, here, there] = [parsed(await textOf(ask.git, entry.before)), parsed(readFileSync(join(ask.cwd, entry.path), 'utf8')), parsed(await textOf(ask.git, entry.after))];
    const result = mergeJson(base, here, there);

    return result.merged ? `${JSON.stringify(result.value, null, 2)}\n` : null;
  } catch {
    return null;
  }
}

function sideNameOf(path: string, from: string, taken: (name: string) => boolean): string {
  const board = BOARD_FILE.exec(path);
  const slug = `${MARK}${slugOf(from)}`;
  const slash = path.lastIndexOf('/') + 1;
  const dot = path.lastIndexOf('.');
  const split = dot > slash ? dot : path.length;

  for (let n = 1; ; n++) {
    const suffix = n === 1 ? slug : `${slug}-${n}`;
    const name = board ? `${board[1]}${board[2]}-${suffix}/${board[3]}` : `${path.slice(0, split)}.${suffix}${path.slice(split)}`;
    if (!taken(name)) {
      return name;
    }
  }
}

async function sideText(ask: BringAsk, entry: Entry): Promise<string | null> {
  if (!JOINABLE.test(entry.path)) {
    return null;
  }

  try {
    const there = parsed(await textOf(ask.git, entry.after)) as { name?: unknown } | undefined;
    if (typeof there?.name !== 'string') {
      return null;
    }

    return `${JSON.stringify({ ...there, name: `${there.name} (${ask.from})` }, null, 2)}\n`;
  } catch {
    return null;
  }
}

export async function planBringIn(ask: BringAsk): Promise<Item[]> {
  const entries = await entriesOf(ask);
  const here = await workingIds(ask, entries.map((entry) => entry.path));
  const chosen = new Set<string>();
  const items: Item[] = [];

  for (const entry of entries) {
    const mine = here.get(entry.path) ?? null;
    const base = { path: entry.path, mode: entry.mode, target: null, blob: entry.after, text: null };
    if (mine === entry.after) {
      continue;
    }
    if (mine === entry.before) {
      items.push({ ...base, do: entry.after ? Do.Write : Do.Remove });
      continue;
    }
    if (!entry.after) {
      items.push({ ...base, do: Do.Keep });
      continue;
    }

    const text = await joined(ask, entry);
    if (text !== null) {
      items.push({ ...base, do: Do.Merge, text });
      continue;
    }

    const target = sideNameOf(entry.path, ask.from, (name) => chosen.has(name) || existsSync(join(ask.cwd, name)));
    chosen.add(target);
    items.push({ ...base, do: Do.Side, target, text: await sideText(ask, entry) });
  }

  return items;
}

const WORDS: Record<Do, (item: Item, from: string) => string> = {
  [Do.Write]: ({ path }, from) => `${path} changed in ${from}.`,
  [Do.Remove]: ({ path }, from) => `${path} was deleted in ${from}.`,
  [Do.Merge]: ({ path }, from) => `${path} changed here and in ${from}. Both changes are joined.`,
  [Do.Side]: ({ path, target }, from) => `${path} changed here and in ${from}. Yours stays, theirs is next to it as ${target}.`,
  [Do.Keep]: ({ path }, from) => `${path} was deleted in ${from} and changed here. Yours stays.`
};

export const sentenceOf = (item: Item, from: string): string => WORDS[item.do](item, from);

type Write = { path: string; bytes: Buffer | null; mode: string };

async function writesOf(ask: BringAsk, items: Item[]): Promise<Write[]> {
  const writes: Write[] = [];

  for (const item of items) {
    if (item.do === Do.Keep) {
      continue;
    }
    if (item.do === Do.Remove) {
      writes.push({ path: item.path, bytes: null, mode: item.mode });
      continue;
    }

    const bytes = item.text !== null ? Buffer.from(item.text) : Buffer.from(await ask.git(['cat-file', 'blob', item.blob as string], { output: Output.Base64 }), 'base64');
    writes.push({ path: item.target ?? item.path, bytes, mode: item.mode });
  }

  return writes;
}

const modeOfFile = (path: string): string => ((lstatSync(path).mode & EXECUTABLE_BITS) > 0 ? '100755' : '100644');

async function recordUndo(ask: Pick<BringAsk, 'git' | 'cwd' | 'nowMs'>, writes: Write[], tag = ''): Promise<string> {
  const { git, cwd, nowMs } = ask;
  const gitDir = (await git(['rev-parse', '--absolute-git-dir'])).trim();
  const index = join(gitDir, UNDO_INDEX_FILE);
  const env = { GIT_INDEX_FILE: index };
  const record: UndoNote = { after: {} };
  rmSync(index, { force: true });

  for (const write of writes) {
    record.after[write.path] = write.bytes ? blobIdOf(write.bytes) : null;
    if (!existsSync(join(cwd, write.path))) {
      continue;
    }

    const blob = (await git(['hash-object', '-w', '--no-filters', '--', write.path])).trim();
    await git(['update-index', '--add', '--cacheinfo', `${modeOfFile(join(cwd, write.path))},${blob},${write.path}`], { env });
  }

  const note = (await git(['hash-object', '-w', '--stdin'], { input: JSON.stringify(record) })).trim();
  await git(['update-index', '--add', '--cacheinfo', `100644,${note},${RECORD_FILE}`], { env });
  const tree = (await git(['write-tree'], { env })).trim();
  const commit = (await git(['commit-tree', tree, '-m', RECORD_MESSAGE], { env: { ...env, ...IDENTITY } })).trim();
  const ref = `${UNDO_REF_PREFIX}${nowMs}${tag}`;
  await git(['update-ref', ref, commit]);
  rmSync(index, { force: true });

  return ref;
}

function put(cwd: string, { path, bytes, mode }: Write): void {
  const file = join(cwd, path);
  if (!bytes) {
    rmSync(file, { force: true });

    return;
  }

  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes, { mode: mode === '100755' ? 0o755 : 0o644 });
}

export async function bringIn(ask: BringAsk): Promise<BroughtIn> {
  const items = await planBringIn(ask);
  const writes = await writesOf(ask, items);
  if (writes.length === 0) {
    return { items, undoRef: null };
  }

  const undoRef = await recordUndo(ask, writes);
  writes.forEach((write) => put(ask.cwd, write));

  return { items, undoRef };
}

export async function undoBringIn({ git, cwd, undoRef }: { git: Git; cwd: string; undoRef: string }): Promise<Undone> {
  const record = JSON.parse((await textOf(git, (await git(['rev-parse', `${undoRef}:${RECORD_FILE}`])).trim())) as string) as UndoNote;
  const listed = (await git(['ls-tree', '-r', '-z', undoRef])).split('\0').filter(Boolean);
  const before = new Map(listed.map((line) => [line.slice(line.indexOf('\t') + 1), { mode: line.split(' ')[0], sha: line.split(' ')[2].split('\t')[0] }]));
  const paths = Object.keys(record.after);
  const current = await workingIds({ git, cwd }, paths);
  const restored: string[] = [];
  const changedSince: string[] = [];

  for (const path of paths) {
    if (current.get(path) !== record.after[path]) {
      changedSince.push(path);
      continue;
    }

    const old = before.get(path);
    put(cwd, { path, bytes: old ? Buffer.from(await git(['cat-file', 'blob', old.sha], { output: Output.Base64 }), 'base64') : null, mode: old?.mode ?? '100644' });
    restored.push(path);
  }

  return { restored, changedSince };
}

const KEPT_TAG = '-keep';

const isPlainFile = (cwd: string, path: string): boolean => isSafePath(path) && existsSync(join(cwd, path)) && lstatSync(join(cwd, path)).isFile();

export async function keepOne({ git, cwd, path, copy, keep, nowMs }: { git: Git; cwd: string; path: string; copy: string; keep: Keep; nowMs: number }): Promise<string | null> {
  if (!isPlainFile(cwd, path) || !isPlainFile(cwd, copy)) {
    return null;
  }
  if (keep === Keep.Here) {
    rmSync(join(cwd, copy), { force: true });

    return null;
  }

  const bytes = readFileSync(join(cwd, copy));
  const mode = modeOfFile(join(cwd, path));
  const writes: Write[] = [{ path, bytes, mode }, { path: copy, bytes: null, mode }];
  const undoRef = await recordUndo({ git, cwd, nowMs }, writes, KEPT_TAG);
  writes.forEach((write) => put(cwd, write));

  return undoRef;
}
