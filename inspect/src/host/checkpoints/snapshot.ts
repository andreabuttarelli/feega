import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, rmSync } from 'node:fs';
import { chmod, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { NO_BLOCKS, Touch, blockedPath } from '../governance/hard-blocks';
import type { Runner } from '../git-runner';

export const CHECKPOINT_REF = 'refs/feega/checkpoints/';

export enum Reason {
  Start = 'start',
  Pause = 'pause',
  BigTurn = 'big turn',
  Publish = 'publish',
  GoingBack = 'going back',
  Closing = 'closing',
  ByHand = 'by hand'
}

export type Checkpoint = { ref: string; commit: string; tree: string; title: string; line: string; reason: string; at: number };

export type Made = { checkpoint: Checkpoint; created: boolean };

const AUTHOR = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'checkpoints@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'checkpoints@feega.app' };
const FIELD = '%00';
const ROW_END = '%1e';
const EXECUTABLE = '100755';
const SYMLINK = '120000';
const REASON_PREFIX = 'Reason: ';
const MS = 1000;

const inside = async (git: Runner, root: string) => (await git.run(root, ['rev-parse', '--is-inside-work-tree'])).out.toString().trim() === 'true';

async function placeOf(git: Runner, root: string): Promise<{ top: string; prefix: string }> {
  const top = await git.text(root, ['rev-parse', '--show-toplevel']);
  const prefix = (await git.text(root, ['rev-parse', '--show-prefix'])).trim();

  return { top, prefix };
}

export const hasGit = (git: Runner, root: string) => inside(git, root);

const SECRET_EXTRAS = /\.(pem|key|p12|pfx|keystore)$/i;
const GITLINK = '160000';
const NESTED_REPO = '/';

const SAFE = ['-c', 'core.hooksPath=/dev/null', '-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', '-c', 'filter.lfs.clean=cat', '-c', 'filter.lfs.smudge=cat', '-c', 'filter.lfs.process=', '-c', 'filter.lfs.required=false'];

export const safely = (args: string[]) => [...SAFE, ...args];

const isSecret = (path: string) => blockedPath(path, NO_BLOCKS, Touch.Write) !== null || SECRET_EXTRAS.test(path);

export const isKept = (path: string) => !isSecret(path);

const names = (out: Buffer) => out.toString('utf8').split('\0').filter(Boolean);

const foldersOf = (path: string) => path.split('/').slice(0, -1).map((_, at, parts) => parts.slice(0, at + 1).join('/'));

async function keptPaths(git: Runner, top: string): Promise<string[]> {
  const [listed, gone, staged] = await Promise.all([
    git.must(top, ['ls-files', '-z', '--full-name', '--cached', '--others', '--exclude-standard']),
    git.must(top, ['ls-files', '-z', '--full-name', '--deleted']),
    git.must(top, ['ls-files', '-z', '-s', '--full-name'])
  ]);
  const missing = new Set(names(gone.out));
  const links = new Set(names(staged.out).filter((row) => row.startsWith(`${GITLINK} `)).map((row) => row.slice(row.indexOf('\t') + 1)));

  const all = [...new Set(names(listed.out))];
  const folders = new Set(all.flatMap(foldersOf));

  return all.filter((path) => !folders.has(path) && !missing.has(path) && !links.has(path) && !path.endsWith(NESTED_REPO) && isKept(path));
}

const LOCK_WORDS = /lock/i;
const LOCK_TRIES = 8;
const LOCK_WAIT_MS = 120;

const queues = new Map<string, Promise<unknown>>();

const serial = <T>(key: string, work: () => Promise<T>): Promise<T> => {
  const next = (queues.get(key) ?? Promise.resolve()).then(work, work);
  queues.set(key, next.catch(() => undefined));

  return next;
};

async function patient<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= LOCK_TRIES || !LOCK_WORDS.test(String(error))) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, LOCK_WAIT_MS * attempt));
    }
  }
}

const keptIndex = (top: string) => {
  const dir = join(tmpdir(), 'feega-checkpoint-index');
  mkdirSync(dir, { recursive: true });

  return join(dir, `${createHash('sha1').update(top).digest('hex')}.index`);
};

async function refreshed(git: Runner, top: string): Promise<string> {
  const paths = await keptPaths(git, top);
  const env = { GIT_INDEX_FILE: keptIndex(top) };
  const work = join(tmpdir(), `feega-ck-${randomBytes(6).toString('hex')}`);
  mkdirSync(work, { recursive: true });
  try {
    const held = names((await git.must(top, safely(['ls-files', '-z', '--full-name']), env)).out);
    const wanted = new Set(paths);
    const stale = held.filter((path) => !wanted.has(path));
    if (stale.length > 0) {
      const gone = join(work, 'gone');
      await writeFile(gone, stale.join('\0'));
      await git.must(top, safely(['rm', '--cached', '-q', '--ignore-unmatch', '--pathspec-from-file', gone, '--pathspec-file-nul']), env);
    }
    await git.must(top, safely(['update-index', '--add', '--remove', '--replace', '-z', '--stdin']), env, paths.map((path) => `${path}\0`).join(''));

    return (await git.must(top, safely(['write-tree']), env)).out.toString().trim();
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

export async function capture(git: Runner, root: string): Promise<string> {
  const { top } = await placeOf(git, root);

  return serial(top, () => patient(() => refreshed(git, top)));
}

const parse = (row: string): Checkpoint | null => {
  const [ref, commit, tree, title, body, at] = row.split('\0');
  if (!ref || !commit) {
    return null;
  }
  const lines = (body ?? '').split('\n').map((one) => one.trim()).filter(Boolean);
  const reason = lines.find((one) => one.startsWith(REASON_PREFIX))?.slice(REASON_PREFIX.length) ?? '';

  return { ref, commit, tree, title: title ?? '', line: lines.find((one) => !one.startsWith(REASON_PREFIX)) ?? '', reason, at: Number(at) * MS };
};

export async function listCheckpoints(git: Runner, root: string): Promise<Checkpoint[]> {
  if (!(await inside(git, root))) {
    return [];
  }
  const format = ['%(refname)', '%(objectname)', '%(tree)', '%(contents:subject)', '%(contents:body)', '%(committerdate:unix)'].join(FIELD) + ROW_END;
  const out = (await git.must(root, ['for-each-ref', '--sort=-refname', `--format=${format}`, CHECKPOINT_REF])).out.toString('utf8');

  return out.split('\x1e').map((row) => parse(row.replace(/^\n/, ''))).filter((one): one is Checkpoint => one !== null);
}

export type Words = { title: string; line: string; reason: Reason };

export type WordsOrFn = Words | ((tree: string, previous: string | null) => Promise<Words>);

export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

export async function changedFiles(git: Runner, root: string, from: string | null, to: string): Promise<string[]> {
  const out = (await git.must(root, ['diff-tree', '-r', '-z', '--no-renames', '--name-only', from ?? EMPTY_TREE, to])).out.toString('utf8');

  return out.split('\0').filter(Boolean);
}

async function commitOf(git: Runner, root: string, tree: string, words: Words, parent: string | null): Promise<Checkpoint> {
  const { top } = await placeOf(git, root);
  const message = `${words.title}\n\n${words.line}\n\n${REASON_PREFIX}${words.reason}\n`;
  const made = await git.must(top, safely(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', message]), AUTHOR);
  const commit = made.out.toString().trim();
  const ref = `${CHECKPOINT_REF}${String(Date.now()).padStart(15, '0')}-${randomBytes(2).toString('hex')}`;
  await patient(() => git.must(top, safely(['update-ref', ref, commit])));

  return { ref, commit, tree, title: words.title, line: words.line, reason: words.reason, at: Date.now() };
}

export async function makeCheckpoint(git: Runner, root: string, words: WordsOrFn): Promise<Made | null> {
  if (!(await inside(git, root))) {
    return null;
  }
  const tree = await capture(git, root);
  const [latest] = await listCheckpoints(git, root);
  if (latest && latest.tree === tree) {
    return { checkpoint: latest, created: false };
  }
  const said = typeof words === 'function' ? await words(tree, latest?.tree ?? null) : words;

  return { checkpoint: await commitOf(git, root, tree, said, latest?.commit ?? null), created: true };
}

type Raw = { status: string; mode: string; sha: string; path: string };

function rawRows(text: string): Raw[] {
  const parts = text.split('\0');
  const rows: Raw[] = [];
  for (let at = 0; at + 1 < parts.length; at += 2) {
    const head = parts[at].match(/^:(\d+) (\d+) ([0-9a-f]+) ([0-9a-f]+) (\w)/);
    head && rows.push({ status: head[5], mode: head[2], sha: head[4], path: parts[at + 1] });
  }

  return rows;
}

export type Back = { undo: Checkpoint; written: number; removed: number };

export async function goBack(git: Runner, root: string, target: Checkpoint): Promise<Back | null> {
  const before = await makeCheckpoint(git, root, { title: 'Before going back', line: `Saved your work before returning to ${target.title}`, reason: Reason.GoingBack });
  if (!before) {
    return null;
  }
  const { top } = await placeOf(git, root);
  const raw = (await git.must(top, ['diff-tree', '-r', '-z', '--no-renames', '--raw', before.checkpoint.tree, target.tree])).out.toString('utf8');
  const rows = rawRows(raw);
  const contents = new Map<string, Buffer>();
  for (const row of rows.filter((one) => one.status !== 'D')) {
    contents.set(row.path, (await git.must(top, ['cat-file', 'blob', row.sha])).out);
  }
  let written = 0;
  let removed = 0;
  for (const row of rows) {
    const full = join(top, row.path);
    if (row.status === 'D') {
      await rm(full, { force: true });
      removed++;
      continue;
    }
    await mkdir(dirname(full), { recursive: true });
    await rm(full, { force: true });
    row.mode === SYMLINK ? await symlink(contents.get(row.path)!.toString('utf8'), full) : await writeFile(full, contents.get(row.path)!);
    row.mode === EXECUTABLE && (await chmod(full, 0o755));
    written++;
  }

  return { undo: before.checkpoint, written, removed };
}
