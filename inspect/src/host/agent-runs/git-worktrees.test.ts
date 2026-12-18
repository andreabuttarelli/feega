import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gitWorktrees } from './git-worktrees';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

function repo(sub = '') {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-wt-')));
  made.push(parent);
  const top = join(parent, 'site');
  mkdirSync(join(top, sub, 'src'), { recursive: true });
  sh(top, 'init', '-q', '-b', 'main');
  writeFileSync(join(top, sub, 'src/a.txt'), 'a\n');
  writeFileSync(join(top, sub, 'src/b.txt'), 'b\n');
  writeFileSync(join(top, '.gitignore'), 'ignored.txt\n');
  sh(top, 'add', '-A');
  sh(top, 'commit', '-q', '-m', 'first');

  return { top, root: join(top, sub), base: sh(top, 'rev-parse', 'HEAD') };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('gitWorktrees', () => {
  it('adds a worktree beside the project on feega/agent-<id> at the base, leaving the user tree alone', async () => {
    const { top, root, base } = repo();
    writeFileSync(join(root, 'src/a.txt'), 'user is mid-edit\n');
    const status = sh(top, 'status', '--porcelain');

    const checkout = await gitWorktrees(root, ENV).add('one', base);

    expect(checkout.branch).toBe('feega/agent-one');
    expect(dirname(dirname(checkout.dir))).toBe(dirname(top));
    expect(checkout.dir.startsWith(top)).toBe(false);
    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('a\n');
    expect(sh(checkout.dir, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('feega/agent-one');
    expect(sh(top, 'status', '--porcelain')).toBe(status);
    expect(sh(top, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
  });

  it('reports what the agent added, changed and deleted against the base, ignoring ignored files', async () => {
    const { root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const { dir } = await worktrees.add('one', base);

    writeFileSync(join(dir, 'src/a.txt'), 'rounder\n');
    rmSync(join(dir, 'src/b.txt'));
    writeFileSync(join(dir, 'src/new.txt'), 'new\n');
    writeFileSync(join(dir, 'ignored.txt'), 'nope\n');

    const delta = await worktrees.delta({ id: 'one', dir, home: dir, branch: 'feega/agent-one', base });
    const byPath = Object.fromEntries(delta.map((d) => [d.path, [d.before?.toString() ?? null, d.after?.toString() ?? null]]));

    expect(byPath).toEqual({ 'src/a.txt': ['a\n', 'rounder\n'], 'src/b.txt': ['b\n', null], 'src/new.txt': [null, 'new\n'] });
  });

  it('keeps parallel worktrees apart', async () => {
    const { root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const one = await worktrees.add('one', base);
    const two = await worktrees.add('two', base);

    writeFileSync(join(one.dir, 'src/a.txt'), 'from one\n');
    writeFileSync(join(two.dir, 'src/a.txt'), 'from two\n');

    expect((await worktrees.delta(one)).map((d) => d.after?.toString())).toEqual(['from one\n']);
    expect((await worktrees.delta(two)).map((d) => d.after?.toString())).toEqual(['from two\n']);
    expect(readFileSync(join(root, 'src/a.txt'), 'utf8')).toBe('a\n');
  });

  it('works when the project is a folder inside the repository', async () => {
    const { top, root, base } = repo('apps/web');
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);

    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('a\n');
    writeFileSync(join(checkout.dir, 'src/a.txt'), 'changed\n');

    const delta = await worktrees.delta(checkout);

    expect(delta.map((d) => d.path)).toEqual(['src/a.txt']);
    expect(delta[0].before?.toString()).toBe('a\n');
    expect(checkout.home.startsWith(top)).toBe(false);
  });

  it('removes the worktree and its branch, and lists leftovers until then', async () => {
    const { top, root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);
    await worktrees.add('two', base);

    expect((await worktrees.leftovers()).map((l) => l.id).sort()).toEqual(['one', 'two']);

    await worktrees.remove(checkout);

    expect(existsSync(checkout.home)).toBe(false);
    expect(sh(top, 'branch', '--list', 'feega/agent-one')).toBe('');
    expect((await worktrees.leftovers()).map((l) => l.id)).toEqual(['two']);
    expect(sh(top, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
  });

  it('removes a worktree whose folder is already gone', async () => {
    const { top, root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);
    rmSync(checkout.home, { recursive: true });

    await worktrees.remove(checkout);

    expect(sh(top, 'branch', '--list', 'feega/agent-one')).toBe('');
    expect(await worktrees.leftovers()).toEqual([]);
  });

  it('commits with the summary of the turn, falling back to Agent changes', async () => {
    const { root, base } = repo();
    const worktrees = gitWorktrees(root, ENV);
    const one = await worktrees.add('one', base);
    writeFileSync(join(one.dir, 'src/a.txt'), 'one\n');
    await worktrees.delta(one, 'Made a one');
    const two = await worktrees.add('two', base);
    writeFileSync(join(two.dir, 'src/a.txt'), 'two\n');
    await worktrees.delta(two);

    expect(sh(one.home, 'log', '-1', '--format=%s')).toBe('Made a one');
    expect(sh(two.home, 'log', '-1', '--format=%s')).toBe('Agent changes');
  });

  it('links the installed dependencies into the worktree so no install runs there', async () => {
    const { top, root } = repo();
    writeFileSync(join(top, '.gitignore'), 'node_modules\n');
    sh(top, 'commit', '-qam', 'ignore dependencies');
    const base = sh(top, 'rev-parse', 'HEAD');
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });

    const checkout = await gitWorktrees(root, ENV).add('one', base);

    expect(lstatSync(join(checkout.dir, 'node_modules/pkg')).isSymbolicLink()).toBe(true);
    expect(existsSync(join(checkout.dir, 'node_modules/pkg'))).toBe(true);
  });

  it('keeps the dependency link out of the agent changes', async () => {
    const { top, root } = repo();
    writeFileSync(join(top, '.gitignore'), 'node_modules\n');
    sh(top, 'commit', '-qam', 'ignore dependencies');
    const base = sh(top, 'rev-parse', 'HEAD');
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });
    const worktrees = gitWorktrees(root, ENV);
    const checkout = await worktrees.add('one', base);
    writeFileSync(join(checkout.dir, 'src/c.txt'), 'c\n');

    const changes = await worktrees.delta(checkout);

    expect(changes.map((change) => change.path)).toEqual(['src/c.txt']);
  });

  it('does not link dependencies when git would track the link', async () => {
    const { root, base } = repo();
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });

    const checkout = await gitWorktrees(root, ENV).add('one', base);

    expect(existsSync(join(checkout.dir, 'node_modules'))).toBe(false);
  });

  it('gives the worktree its own vite cache and leaves the project one alone', async () => {
    const { top, root, base } = repo();
    writeFileSync(join(top, '.gitignore'), 'node_modules\n');
    mkdirSync(join(root, 'node_modules/.vite/deps'), { recursive: true });
    mkdirSync(join(root, 'node_modules/pkg'), { recursive: true });
    writeFileSync(join(root, 'node_modules/pkg/index.js'), 'x\n');
    writeFileSync(join(root, 'node_modules/.vite/deps/main.json'), 'main\n');
    sh(top, 'add', '-A');
    sh(top, 'commit', '-q', '-m', 'ignore');

    const { dir } = await gitWorktrees(root, ENV).add('cache', sh(top, 'rev-parse', 'HEAD'));
    mkdirSync(join(dir, 'node_modules/.vite/deps'), { recursive: true });
    writeFileSync(join(dir, 'node_modules/.vite/deps/tree.json'), 'tree\n');

    expect(readFileSync(join(dir, 'node_modules/pkg/index.js'), 'utf8')).toBe('x\n');
    expect(lstatSync(join(dir, 'node_modules')).isSymbolicLink()).toBe(false);
    expect(existsSync(join(root, 'node_modules/.vite/deps/tree.json'))).toBe(false);
    expect(readFileSync(join(root, 'node_modules/.vite/deps/main.json'), 'utf8')).toBe('main\n');
    expect(base).toBeTruthy();
  });
});
