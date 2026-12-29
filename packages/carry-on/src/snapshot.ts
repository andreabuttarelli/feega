import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Git } from './git';
import { pathspecList } from './project-paths';
import { HeldReason, SECRET_CONTENT_ERE, reasonOfName, type Held } from './secrets';

export enum SkipReason {
  Submodule = 'submodule',
  Lfs = 'lfs'
}

export type Skipped = { path: string; why: SkipReason };

export type Snapshot = { tree: string; commit: string | null; changed: boolean; held: Held[]; skipped: Skipped[] };

export type SnapshotAsk = { previousTree: string | null; index?: string; message?: string; leaveOut?: string[] };

type Entry = { mode: string; sha: string; path: string };

const INDEX_FILE = 'feega-carry-index';
const GITLINK_MODE = '160000';
const LFS_FILTER = 'lfs';
const NUL = '\0';
const GREP_BATCH = 200;
const COMMIT_MESSAGE = 'Feega carry-on [skip ci]';
const IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'carry-on@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'carry-on@feega.app' };
const ENTRY = /^(\d+) ([0-9a-f]+) \d+\t(.*)$/s;
const TREE_ENTRY = /^(\d+) \w+ ([0-9a-f]+)\t(.*)$/s;

const parseWith = (text: string, pattern: RegExp): Entry[] =>
  text
    .split(NUL)
    .filter(Boolean)
    .flatMap((record) => {
      const match = record.match(pattern);

      return match ? [{ mode: match[1], sha: match[2], path: match[3] }] : [];
    });

async function attempt(run: () => Promise<string>): Promise<string> {
  try {
    return await run();
  } catch {
    return '';
  }
}

async function headOf(git: Git): Promise<string | null> {
  const head = (await attempt(() => git(['rev-parse', '-q', '--verify', 'HEAD']))).trim();

  return head || null;
}

async function warmIndex(git: Git, env: Record<string, string>, indexPath: string): Promise<void> {
  if (existsSync(indexPath) || !(await headOf(git))) {
    return;
  }

  await git(['read-tree', 'HEAD'], { env });
}

async function heldIn(git: Git, env: Record<string, string>, entries: Entry[]): Promise<Held[]> {
  const byName = entries.flatMap(({ path }) => {
    const reason = reasonOfName(path);

    return reason ? [{ path, reason }] : [];
  });
  const named = new Set(byName.map((held) => held.path));
  const unnamed = entries.filter((entry) => !named.has(entry.path) && entry.mode !== GITLINK_MODE);
  const content: Held[] = [];

  for (let at = 0; at < unnamed.length; at += GREP_BATCH) {
    const specs = unnamed.slice(at, at + GREP_BATCH).map((entry) => `:(literal)${entry.path}`);
    const found = await attempt(() => git(['grep', '--cached', '-l', '-I', '-z', '-E', '-e', SECRET_CONTENT_ERE, '--', ...specs], { env }));
    content.push(...found.split(NUL).filter(Boolean).map((path): Held => ({ path, reason: HeldReason.Content })));
  }

  return [...byName, ...content];
}

async function lfsPaths(git: Git, entries: Entry[]): Promise<string[]> {
  if (entries.length === 0) {
    return [];
  }

  const output = await attempt(() => git(['check-attr', '--stdin', '-z', 'filter'], { input: entries.map((entry) => entry.path).join(NUL) + NUL }));
  const fields = output.split(NUL);
  const found: string[] = [];

  for (let at = 0; at + 2 < fields.length; at += 3) {
    if (fields[at + 2] === LFS_FILTER) {
      found.push(fields[at]);
    }
  }

  return found;
}

async function putBack(git: Git, env: Record<string, string>, paths: string[]): Promise<void> {
  const inHead = new Map(parseWith(await attempt(() => git(['ls-tree', '-r', '-z', 'HEAD'])), TREE_ENTRY).map((entry) => [entry.path, entry]));
  const lines = paths.map((path) => {
    const entry = inHead.get(path);

    return entry ? `${entry.mode} ${entry.sha}\t${path}` : `0 ${'0'.repeat(40)}\t${path}`;
  });

  await git(['update-index', '-z', '--index-info'], { env, input: lines.join(NUL) + NUL });
}

const RAW_CHANGE = /^:\d+ (\d+) [0-9a-f]+ ([0-9a-f]+) (\w)/;
const DELETED = 'D';

async function changedFromHead(git: Git, env: Record<string, string>, head: string | null): Promise<Entry[]> {
  if (!head) {
    return parseWith(await git(['ls-files', '-s', '-z'], { env }), ENTRY);
  }

  const tokens = (await git(['diff-index', '--cached', '--raw', '-z', '--no-renames', 'HEAD'], { env })).split(NUL);
  const changed: Entry[] = [];

  for (let at = 0; at + 1 < tokens.length; at += 2) {
    const match = tokens[at].match(RAW_CHANGE);
    if (match && match[3] !== DELETED) {
      changed.push({ mode: match[1], sha: match[2], path: tokens[at + 1] });
    }
  }

  return changed;
}

async function skipSome(git: Git, env: Record<string, string>, entries: Entry[]): Promise<Skipped[]> {
  const gitlinks = parseWith(await git(['ls-files', '-s', '-z'], { env }), ENTRY).filter((entry) => entry.mode === GITLINK_MODE);
  const submodules = gitlinks.map((entry): Skipped => ({ path: entry.path, why: SkipReason.Submodule }));
  const lfs = (await lfsPaths(git, entries.filter((entry) => entry.mode !== GITLINK_MODE))).map((path): Skipped => ({ path, why: SkipReason.Lfs }));
  const skipped = [...submodules, ...lfs];
  if (skipped.length > 0) {
    await putBack(git, env, skipped.map((skip) => skip.path));
  }

  return skipped;
}

export async function snapshotOf(git: Git, { previousTree, index, message = COMMIT_MESSAGE, leaveOut = [] }: SnapshotAsk): Promise<Snapshot> {
  const indexPath = index ?? join((await git(['rev-parse', '--absolute-git-dir'])).trim(), INDEX_FILE);
  const env = { GIT_INDEX_FILE: indexPath };

  await warmIndex(git, env, indexPath);
  await attempt(() => git(['add', '-A', '--', '.', ...pathspecList(), ...leaveOut], { env }));

  const head = await headOf(git);
  const entries = await changedFromHead(git, env, head);
  const held = await heldIn(git, env, entries);
  const heldPaths = new Set(held.map((one) => one.path));
  const skipped = await skipSome(git, env, entries.filter((entry) => !heldPaths.has(entry.path)));
  if (held.length > 0) {
    await putBack(git, env, [...heldPaths]);
  }

  const tree = (await git(['write-tree'], { env })).trim();
  if (tree === previousTree) {
    return { tree, commit: null, changed: false, held, skipped };
  }

  const commit = (await git(['commit-tree', tree, ...(head ? ['-p', head] : []), '-m', message], { env: { ...env, ...IDENTITY } })).trim();

  return { tree, commit, changed: true, held, skipped };
}
