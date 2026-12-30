import { access, lstat, mkdir, readdir, rm, symlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { runnerOf, type Run } from '../git-runner';
import { MCP_FILES } from '../ai/mcp/mcp-paths';
import { PROPOSED_DIR, SKILL_DIRS } from '../ai/skills/skill-paths';
import { CHECKPOINT_REF } from '../checkpoints/snapshot';
import { HOME_DIR, branchIdOf, isPeekPath, peekIdOf } from './peek-path';
import { UNSAVED_REFS_GLOB, unsavedRefOf } from './unsaved-base';
import { WORKTREE_KINDS, WorktreeKind, type Checkout, type Delta, type Leftover, type Worktrees } from './worktrees';

const FALLBACK_IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'noreply@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'noreply@feega.app' };
const COMMIT_FALLBACK = 'Agent changes';
const MUST_BE_NEW = '';
const HEAD_ROW = 'worktree ';
const BRANCH_ROW = 'branch ';
const DEPENDENCIES = 'node_modules';
const OWN_CACHES = new Set(['.vite']);
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const STATUS_PREFIX = 3;
const DEPENDENCY_PATHS = `:(exclude,glob)**/${DEPENDENCIES}/**`;

enum Source {
  Found = 'found',
  Made = 'made'
}

const SHARED = [...[...SKILL_DIRS, ...MCP_FILES].map((path) => ({ path, source: Source.Found })), { path: PROPOSED_DIR, source: Source.Made }];

const nul = (run: Run) => run.out.toString('utf8').split('\0').filter(Boolean);

const exists = (path: string) => access(path).then(() => true, () => false);

export async function linkedShared(home: string, where: string): Promise<string[]> {
  const bases = where ? ['', where] : [''];
  const found: string[] = [];
  for (const path of bases.flatMap((base) => SHARED.map((entry) => join(base, entry.path)))) {
    const stat = await lstat(join(home, path)).catch(() => null);
    if (stat?.isSymbolicLink()) {
      found.push(path);
    }
  }

  return found;
}

export type Peeks = { peek: (branch: string) => Promise<string>; checkoutOf: (branch: string) => Promise<string>; unpeek: (path: string) => Promise<void> };

export function gitWorktrees(root: string, base: NodeJS.ProcessEnv = process.env, kind: WorktreeKind = WorktreeKind.Agent): Worktrees & Peeks {
  const { run, must, text } = runnerOf('git', base);
  const branchRoot = WORKTREE_KINDS[kind].branchRoot;
  const branchRef = `refs/heads/${branchRoot}`;

  const identity = async (cwd: string) => ((await run(cwd, ['var', 'GIT_COMMITTER_IDENT'])).code === 0 ? {} : FALLBACK_IDENTITY);

  const blob = async (cwd: string, rev: string, path: string): Promise<Buffer | null> => {
    const done = await run(cwd, ['cat-file', 'blob', `${rev}:${path}`]);

    return done.code === 0 ? done.out : null;
  };

  const top = () => text(root, ['rev-parse', '--show-toplevel']);

  const prefix = () => text(root, ['rev-parse', '--show-prefix']);

  const homeOf = async (id: string) => join(dirname(await top()), HOME_DIR, id);

  async function dependencyDirs(): Promise<string[]> {
    const listed = nul(await must(await top(), ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory']));

    return listed.map((path) => path.replace(/\/$/, '')).filter((path) => basename(path) === DEPENDENCIES);
  }

  async function linkDependencies(from: string, to: string, path: string) {
    const source = join(from, path);
    const target = join(to, path);
    if (await exists(target)) {
      return;
    }

    await mkdir(target, { recursive: true });
    const entries = (await readdir(source)).filter((entry) => !OWN_CACHES.has(entry));
    await Promise.all(entries.map((entry) => symlink(join(source, entry), join(target, entry))));
    if ((await run(to, ['check-ignore', '-q', path])).code !== 0) {
      await rm(target, { recursive: true });
    }
  }

  async function linkShared(from: string, to: string) {
    for (const { path, source } of SHARED) {
      if (source === Source.Made) {
        await mkdir(join(from, path), { recursive: true });
      }
      const taken = await lstat(join(to, path)).then(() => true, () => false);
      if (taken || !(await exists(join(from, path)))) {
        continue;
      }

      await mkdir(dirname(join(to, path)), { recursive: true });
      await symlink(join(from, path), join(to, path));
    }
  }

  const sharedLinks = async (home: string) => linkedShared(home, await prefix());

  async function linkSiblings(origin: string, shelf: string) {
    const skipped = new Set([HOME_DIR, basename(origin)]);
    const siblings = (await readdir(dirname(origin))).filter((entry) => !skipped.has(entry));
    await Promise.all(siblings.map((entry) => symlink(join(dirname(origin), entry), join(shelf, entry)).catch(() => undefined)));
  }

  async function add(id: string, rev: string): Promise<Checkout> {
    const home = await homeOf(id);
    const branch = `${branchRoot}${id}`;
    const unsaved = Number(await text(root, ['rev-list', '--count', rev, '--not', `--exclude=${branchRoot}*`, '--branches', '--remotes', '--tags', 'HEAD'])) > 0;
    unsaved && (await must(root, ['update-ref', unsavedRefOf(branch), rev, MUST_BE_NEW]));
    await must(root, ['worktree', 'add', '-q', '-b', branch, home, rev]).catch(async (error) => {
      unsaved && (await run(root, ['update-ref', '-d', unsavedRefOf(branch)]));
      throw error;
    });
    const dir = join(home, await prefix());
    const origin = await top();
    await linkSiblings(origin, dirname(home));
    await linkShared(origin, home);
    if (dir !== home) {
      await linkShared(join(origin, await prefix()), dir);
    }
    for (const path of await dependencyDirs()) {
      await linkDependencies(origin, home, path);
    }

    return { id, home, dir, branch, base: rev };
  }

  async function peek(branch: string): Promise<string> {
    const home = await homeOf(peekIdOf(branch));
    if (await exists(home)) {
      return home;
    }

    return placed(home, ['--detach', home, branch]);
  }

  async function checkoutOf(branch: string): Promise<string> {
    let attempt = 0;
    while (await exists(await homeOf(branchIdOf(branch, attempt)))) {
      attempt += 1;
    }
    const home = await homeOf(branchIdOf(branch, attempt));

    return placed(home, [home, branch]);
  }

  async function placed(home: string, args: string[]): Promise<string> {
    await must(root, ['worktree', 'add', '-q', ...args]);
    const origin = await top();
    await linkSiblings(origin, dirname(home));
    await linkShared(origin, home);
    for (const path of await dependencyDirs()) {
      await linkDependencies(origin, home, path);
    }

    return home;
  }

  async function changedIn(home: string): Promise<boolean> {
    const links = await sharedLinks(home);
    const changed = nul(await must(home, ['status', '--porcelain', '-z', '--no-renames', '--untracked-files=all'])).map((row) => row.slice(STATUS_PREFIX));

    return changed.some((path) => !links.includes(path) && !path.split('/').includes(DEPENDENCIES));
  }

  async function ownWork(home: string): Promise<boolean> {
    const commits = Number((await text(home, ['rev-list', '--count', 'HEAD', '--not', '--branches', '--remotes', '--tags', `--glob=${CHECKPOINT_REF}*`])).trim());

    return commits > 0 || (await changedIn(home));
  }

  async function unpeek(path: string) {
    if (!isPeekPath(path)) {
      throw new Error(`${path} is not a temporary compare worktree.`);
    }

    if (await ownWork(path).catch(() => true)) {
      return;
    }

    await run(root, ['worktree', 'remove', '--force', path]);
    await run(root, ['worktree', 'prune']);
  }

  async function delta({ home, dir, base: rev }: Checkout, summary?: string): Promise<Delta[]> {
    const env = await identity(home);
    await must(home, ['add', '-A', '--', '.', DEPENDENCY_PATHS]);
    const linked = await sharedLinks(home);
    linked.length > 0 && (await must(home, ['reset', '-q', '--', ...linked]));
    if ((await run(home, ['diff', '--cached', '--quiet'])).code !== 0) {
      await must(home, ['-c', 'commit.gpgsign=false', 'commit', '-q', '--no-verify', '-m', summary?.trim() || COMMIT_FALLBACK], env);
    }

    const where = await prefix();
    const paths = nul(await must(dir, ['diff', '--name-only', '-z', '--no-renames', '--relative', rev, 'HEAD', '--', '.']));

    return Promise.all(paths.map(async (path) => ({ path, before: await blob(home, rev, `${where}${path}`), after: await blob(home, 'HEAD', `${where}${path}`) })));
  }

  const ignoredIn = async (home: string, extra: string[]): Promise<string[]> =>
    nul(await must(home, ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', ...extra])).map((path) => path.replace(/\/$/, ''));

  async function ignored({ home }: Checkout): Promise<string[]> {
    const links = await sharedLinks(home);
    const listed = await ignoredIn(home, ['--directory']);
    const folders = listed.filter((path) => links.some((link) => link.startsWith(`${path}/`)));
    const opened = (await Promise.all(folders.map((folder) => ignoredIn(home, ['--', folder])))).flat();

    return [...listed.filter((path) => !folders.includes(path)), ...opened].filter((path) => basename(path) !== DEPENDENCIES && !links.includes(path));
  }

  async function remove({ home, branch }: Leftover) {
    if (await exists(home)) {
      await must(root, ['worktree', 'remove', '--force', home]);
    }
    await run(root, ['worktree', 'prune']);
    await run(root, ['branch', '-D', branch]);
    await run(root, ['update-ref', '-d', unsavedRefOf(branch)]);
  }

  async function unfinished({ home, branch }: Leftover): Promise<boolean> {
    const own = `refs/heads/${branch}`;
    const ahead = Number((await text(root, ['rev-list', '--count', own, '--not', `--exclude=${branch}`, '--branches', '--remotes', '--tags', `--glob=${UNSAVED_REFS_GLOB}`, 'HEAD'])).trim());
    if (ahead > 0) {
      return true;
    }

    if (!(await exists(home))) {
      return false;
    }

    return changedIn(home);
  }

  async function held(left: Leftover): Promise<Checkout | null> {
    const base = await text(root, ['rev-parse', '-q', '--verify', unsavedRefOf(left.branch)])
      .catch(() => text(root, ['merge-base', `refs/heads/${left.branch}`, 'HEAD']))
      .catch(() => EMPTY_TREE);
    const keep = { ...left, base: base || EMPTY_TREE };

    return (await unfinished(left).catch(() => true)) ? keep : null;
  }

  async function leftovers(): Promise<Leftover[]> {
    const rows = (await text(root, ['worktree', 'list', '--porcelain'])).split('\n\n');
    const found: Leftover[] = [];
    const where = await prefix();
    for (const row of rows) {
      const lines = row.split('\n');
      const home = lines.find((l) => l.startsWith(HEAD_ROW))?.slice(HEAD_ROW.length);
      const ref = lines.find((l) => l.startsWith(BRANCH_ROW))?.slice(BRANCH_ROW.length);
      if (home && ref?.startsWith(branchRef)) {
        found.push({ id: ref.slice(branchRef.length), home, dir: join(home, where), branch: ref.slice('refs/heads/'.length) });
      }
    }

    return found;
  }

  return { root, add, delta, ignored, remove, held, leftovers, peek, checkoutOf, unpeek };
}
