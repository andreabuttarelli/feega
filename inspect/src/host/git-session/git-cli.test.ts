import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitRepo } from './git-cli';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const REF = 'refs/feega/sessions/test';

function repo(commit = true) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-git-cli-')));
  sh(dir, 'init', '-q', '-b', 'main');
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/a.txt'), 'a\n');
  writeFileSync(join(dir, 'src/b.txt'), 'b\n');
  writeFileSync(join(dir, '.gitignore'), 'ignored.txt\n');
  if (commit) {
    sh(dir, 'add', '-A');
    sh(dir, 'commit', '-q', '-m', 'first');
  }

  return dir;
}

const text = (s: string) => Buffer.from(s);

describe('gitRepo', () => {
  it('reports the branch and head, and null outside a repository', async () => {
    const dir = repo();
    const state = await gitRepo(dir, ENV).state();

    expect(state).toEqual({ branch: 'main', head: sh(dir, 'rev-parse', 'HEAD') });

    const plain = realpathSync(mkdtempSync(join(tmpdir(), 'feega-not-git-')));
    expect(await gitRepo(plain, { ...ENV, GIT_CEILING_DIRECTORIES: join(plain, '..') }).state()).toBeNull();
  });

  it('checkpoints on a ref without touching branch, index or working tree', async () => {
    const dir = repo();
    writeFileSync(join(dir, 'src/a.txt'), 'edited\n');
    writeFileSync(join(dir, 'src/b.txt'), 'user work\n');
    sh(dir, 'add', 'src/b.txt');
    const head = sh(dir, 'rev-parse', 'HEAD');
    const statusBefore = sh(dir, 'status', '--porcelain');
    const indexBefore = readFileSync(join(dir, '.git/index'));

    const sha = await gitRepo(dir, ENV).checkpoint(REF, head, [{ path: 'src/a.txt', content: text('edited\n') }], 'one');

    expect(sh(dir, 'rev-parse', REF)).toBe(sha);
    expect(sh(dir, 'rev-parse', `${sha}^`)).toBe(head);
    expect(sh(dir, 'show', `${sha}:src/a.txt`)).toBe('edited');
    expect(sh(dir, 'show', `${sha}:src/b.txt`)).toBe('b');
    expect(sh(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(sh(dir, 'status', '--porcelain')).toBe(statusBefore);
    expect(readFileSync(join(dir, '.git/index')).equals(indexBefore)).toBe(true);
    expect(sh(dir, 'symbolic-ref', '--short', 'HEAD')).toBe('main');
  });

  it('chains checkpoints, deletes files and keeps binary content', async () => {
    const dir = repo();
    const git = gitRepo(dir, ENV);
    const head = sh(dir, 'rev-parse', 'HEAD');
    const bytes = Buffer.from([0, 255, 1, 2, 128]);

    const first = await git.checkpoint(REF, head, [{ path: 'src/img.bin', content: bytes }], 'one');
    const second = await git.checkpoint(REF, first, [{ path: 'src/a.txt', content: null }], 'two');

    expect(sh(dir, 'rev-parse', `${second}^`)).toBe(first);
    expect(sh(dir, 'ls-tree', '-r', '--name-only', second).split('\n')).not.toContain('src/a.txt');
    expect((await git.committed('src/img.bin', second))?.equals(bytes)).toBe(true);
    expect(await git.committed('src/a.txt', second)).toBeNull();
    expect((await git.committed('src/a.txt', first))?.toString()).toBe('a\n');
  });

  it('checkpoints a repository with no commit yet', async () => {
    const dir = repo(false);
    const git = gitRepo(dir, ENV);

    expect(await git.state()).toEqual({ branch: 'main', head: null });

    const sha = await git.checkpoint(REF, null, [{ path: 'src/a.txt', content: text('x\n') }], 'one');

    expect(sh(dir, 'cat-file', '-p', sha)).not.toContain('parent');
    expect(sh(dir, 'show', `${sha}:src/a.txt`)).toBe('x');
  });

  it('works from a subdirectory of the repository', async () => {
    const dir = repo();
    const git = gitRepo(join(dir, 'src'), ENV);
    const sha = await git.checkpoint(REF, sh(dir, 'rev-parse', 'HEAD'), [{ path: 'a.txt', content: text('sub\n') }], 'one');

    expect(sh(dir, 'show', `${sha}:src/a.txt`)).toBe('sub');
    expect((await git.committed('a.txt', 'HEAD'))?.toString()).toBe('a\n');
    expect((await git.working('a.txt'))?.toString()).toBe('a\n');
  });

  it('publishes only the given files onto the current branch and keeps the rest uncommitted', async () => {
    const dir = repo();
    writeFileSync(join(dir, 'src/a.txt'), 'feega\n');
    writeFileSync(join(dir, 'src/b.txt'), 'user\n');
    const before = sh(dir, 'rev-parse', 'HEAD');

    const sha = await gitRepo(dir, ENV).publish([{ path: 'src/a.txt', content: text('feega\n') }], 'Feega: one change');

    expect(sh(dir, 'rev-parse', 'HEAD')).toBe(sha);
    expect(sh(dir, 'rev-parse', `${sha}^`)).toBe(before);
    expect(sh(dir, 'show', `${sha}:src/a.txt`)).toBe('feega');
    expect(sh(dir, 'show', `${sha}:src/b.txt`)).toBe('b');
    expect(sh(dir, 'status', '--porcelain')).toBe('M src/b.txt');
    expect(readFileSync(join(dir, 'src/b.txt'), 'utf8')).toBe('user\n');
  });

  it('publishes the first commit of an empty repository', async () => {
    const dir = repo(false);
    const sha = await gitRepo(dir, ENV).publish([{ path: 'src/a.txt', content: text('a\n') }], 'first');

    expect(sh(dir, 'rev-parse', 'HEAD')).toBe(sha);
    expect(sh(dir, 'ls-tree', '-r', '--name-only', 'HEAD')).toBe('src/a.txt');
  });

  it('publishes a deletion', async () => {
    const dir = repo();
    await gitRepo(dir, ENV).publish([{ path: 'src/a.txt', content: null }], 'drop');

    expect(sh(dir, 'ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('src/a.txt');
  });

  it('lists staged and ignored paths among those asked', async () => {
    const dir = repo();
    writeFileSync(join(dir, 'src/a.txt'), 'staged\n');
    sh(dir, 'add', 'src/a.txt');
    writeFileSync(join(dir, 'ignored.txt'), 'x');
    const git = gitRepo(dir, ENV);

    expect(await git.staged(['src/a.txt', 'src/b.txt'])).toEqual(['src/a.txt']);
    expect(await git.ignored(['ignored.txt', 'src/a.txt'])).toEqual(['ignored.txt']);
  });

  it('knows which revisions exist', async () => {
    const dir = repo();
    const git = gitRepo(dir, ENV);

    expect(await git.has(sh(dir, 'rev-parse', 'HEAD'))).toBe(true);
    expect(await git.has('0'.repeat(40))).toBe(false);
  });
});
