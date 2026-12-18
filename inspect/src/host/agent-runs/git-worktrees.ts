import { access, mkdir, readdir, rm, symlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { runnerOf, type Run } from '../git-runner';
import { WORKTREE_KINDS, WorktreeKind, type Checkout, type Delta, type Leftover, type Worktrees } from './worktrees';

const HOME_DIR = '.feega-worktrees';
const FALLBACK_IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'noreply@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'noreply@feega.app' };
const COMMIT_FALLBACK = 'Agent changes';
const HEAD_ROW = 'worktree ';
const BRANCH_ROW = 'branch ';
const DEPENDENCIES = 'node_modules';
const OWN_CACHES = new Set(['.vite']);

const nul = (run: Run) => run.out.toString('utf8').split('\0').filter(Boolean);

const exists = (path: string) => access(path).then(() => true, () => false);

export function gitWorktrees(root: string, base: NodeJS.ProcessEnv = process.env, kind: WorktreeKind = WorktreeKind.Agent): Worktrees {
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

  async function linkDependencies(from: string, to: string) {
    const source = join(from, DEPENDENCIES);
    const target = join(to, DEPENDENCIES);
    if (!(await exists(source)) || (await exists(target))) {
      return;
    }

    await mkdir(target);
    const entries = (await readdir(source)).filter((entry) => !OWN_CACHES.has(entry));
    await Promise.all(entries.map((entry) => symlink(join(source, entry), join(target, entry))));
    if ((await run(to, ['check-ignore', '-q', DEPENDENCIES])).code !== 0) {
      await rm(target, { recursive: true });
    }
  }

  async function add(id: string, rev: string): Promise<Checkout> {
    const home = await homeOf(id);
    const branch = `${branchRoot}${id}`;
    await must(root, ['worktree', 'add', '-q', '-b', branch, home, rev]);
    const dir = join(home, await prefix());
    await linkDependencies(await top(), home);
    await linkDependencies(root, dir);

    return { id, home, dir, branch, base: rev };
  }

  async function delta({ home, dir, base: rev }: Checkout, summary?: string): Promise<Delta[]> {
    const env = await identity(home);
    await must(home, ['add', '-A']);
    if ((await run(home, ['diff', '--cached', '--quiet'])).code !== 0) {
      await must(home, ['-c', 'commit.gpgsign=false', 'commit', '-q', '--no-verify', '-m', summary?.trim() || COMMIT_FALLBACK], env);
    }

    const where = await prefix();
    const paths = nul(await must(dir, ['diff', '--name-only', '-z', '--no-renames', '--relative', rev, 'HEAD', '--', '.']));

    return Promise.all(paths.map(async (path) => ({ path, before: await blob(home, rev, `${where}${path}`), after: await blob(home, 'HEAD', `${where}${path}`) })));
  }

  async function remove({ home, branch }: Leftover) {
    if (await exists(home)) {
      await must(root, ['worktree', 'remove', '--force', home]);
    }
    await run(root, ['worktree', 'prune']);
    await run(root, ['branch', '-D', branch]);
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

  return { add, delta, remove, leftovers };
}
