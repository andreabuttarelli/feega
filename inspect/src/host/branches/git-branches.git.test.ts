import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState } from '../../messages';
import { nodeGit } from '../node-git';
import { gitBranches } from './git-branches';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const tmp = (name: string) => realpathSync(mkdtempSync(join(tmpdir(), `feega-${name}-`)));

function repo() {
  const root = tmp('branches');
  sh(root, 'init', '-b', 'main');
  writeFileSync(join(root, 'hero.txt'), 'main\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-m', 'First');
  sh(root, 'switch', '-c', 'feat/hero');
  writeFileSync(join(root, 'hero.txt'), 'hero\n');
  sh(root, 'commit', '-am', 'Hero copy');
  sh(root, 'switch', 'main');
  const opened: string[] = [];
  const git = gitBranches({ run: nodeGit(root, ENV), open: async (path) => void opened.push(path) });

  return { root, git, opened, text: () => readFileSync(join(root, 'hero.txt'), 'utf8') };
}

describe('a real repository', () => {
  it('lists the branch, branches by recency, commits and the worktree of the repo', async () => {
    const { root, git } = repo();

    const view = await git.view();

    expect(view).toMatchObject({ state: GitState.Ready, branch: 'main', detached: null, dirty: 0 });
    expect(view.branches.map((b) => b.name)).toEqual(['feat/hero', 'main']);
    expect(view.branches.find((b) => b.current)?.name).toBe('main');
    expect(view.commits).toHaveLength(1);
    expect(view.commits[0]).toMatchObject({ subject: 'First', author: 'T' });
    expect(view.worktrees).toEqual([{ path: root, branch: 'main', current: true }]);
  });

  it('switches branch and the files on disk change', async () => {
    const { git, text } = repo();

    expect(await git.switchBranch('feat/hero')).toEqual({ outcome: BranchOutcome.Done, text: 'Switched to feat/hero.' });

    expect(text()).toBe('hero\n');
    expect((await git.view()).branch).toBe('feat/hero');
  });

  it('refuses to switch with a modified file and leaves it exactly as it was', async () => {
    const { root, git, text } = repo();
    writeFileSync(join(root, 'hero.txt'), 'my unsaved work\n');

    const out = await git.switchBranch('feat/hero');

    expect(out).toEqual({ outcome: BranchOutcome.Dirty, text: 'Commit your 1 change first, then switch branch.' });
    expect(text()).toBe('my unsaved work\n');
    expect(sh(root, 'branch', '--show-current')).toBe('main');
    expect(sh(root, 'stash', 'list')).toBe('');
  });

  it('counts a new untracked file as dirty', async () => {
    const { root, git } = repo();
    writeFileSync(join(root, 'new.txt'), 'x\n');

    expect((await git.switchBranch('feat/hero')).outcome).toBe(BranchOutcome.Dirty);
    expect(existsSync(join(root, 'new.txt'))).toBe(true);
  });

  it('creates a branch from HEAD, carrying uncommitted work along untouched', async () => {
    const { root, git, text } = repo();
    writeFileSync(join(root, 'hero.txt'), 'in progress\n');

    expect(await git.createBranch('fresh')).toEqual({ outcome: BranchOutcome.Done, text: 'Created fresh from main and switched to it.' });

    expect(sh(root, 'branch', '--show-current')).toBe('fresh');
    expect(text()).toBe('in progress\n');
  });

  it('moves uncommitted work to a new branch and leaves the original branch exactly as it was', async () => {
    const { root, git, text } = repo();
    const before = sh(root, 'rev-parse', 'main');
    writeFileSync(join(root, 'hero.txt'), 'in progress\n');
    writeFileSync(join(root, 'new.txt'), 'x\n');

    const out = await git.branchFromCurrent('wip/hero');

    expect(out).toEqual({ outcome: BranchOutcome.Done, text: 'Moved your 2 changes to wip/hero. main is as it was.' });
    expect(sh(root, 'branch', '--show-current')).toBe('wip/hero');
    expect(text()).toBe('in progress\n');
    expect(existsSync(join(root, 'new.txt'))).toBe(true);
    expect(sh(root, 'rev-parse', 'main')).toBe(before);
    expect(sh(root, 'show', 'main:hero.txt')).toBe('main');
    expect(sh(root, 'stash', 'list')).toBe('');
    expect((await git.view()).dirty).toBe(2);

    sh(root, 'switch', '-f', 'main');
    expect(text()).toBe('main\n');
  });

  it('refuses a bad or taken name when moving changes and keeps the tree on the branch', async () => {
    const { root, git } = repo();
    writeFileSync(join(root, 'hero.txt'), 'wip\n');

    expect((await git.branchFromCurrent('has space')).outcome).toBe(BranchOutcome.Failed);
    expect((await git.branchFromCurrent('feat/hero')).text).toBe('A branch named feat/hero already exists.');
    expect(sh(root, 'branch', '--show-current')).toBe('main');
  });

  it('refuses a bad or taken branch name', async () => {
    const { git } = repo();

    expect((await git.createBranch('has space')).outcome).toBe(BranchOutcome.Failed);
    expect((await git.createBranch('feat/hero')).text).toBe('A branch named feat/hero already exists.');
  });

  it('checks out a commit as a detached HEAD', async () => {
    const { root, git } = repo();
    const sha = sh(root, 'rev-parse', 'HEAD');

    const out = await git.checkoutCommit(sha);
    const view = await git.view();

    expect(out.outcome).toBe(BranchOutcome.Done);
    expect(view.branch).toBeNull();
    expect(view.detached).toBe(sha.slice(0, view.detached?.length));
  });

  it('refuses a commit checkout when dirty', async () => {
    const { root, git } = repo();
    writeFileSync(join(root, 'hero.txt'), 'wip\n');

    expect((await git.checkoutCommit(sh(root, 'rev-parse', 'HEAD'))).outcome).toBe(BranchOutcome.Dirty);
    expect(sh(root, 'branch', '--show-current')).toBe('main');
  });

  it('lists a linked worktree and opens it, even with a dirty tree', async () => {
    const { root, git, opened } = repo();
    const linked = join(tmp('linked'), 'wt');
    sh(root, 'worktree', 'add', linked, 'feat/hero');
    writeFileSync(join(root, 'hero.txt'), 'wip\n');

    const view = await git.view();
    const out = await git.openWorktree(linked);

    expect(view.worktrees.map((w) => [w.branch, w.current])).toEqual([['main', true], ['feat/hero', false]]);
    expect(out.outcome).toBe(BranchOutcome.Done);
    expect(opened).toEqual([linked]);
  });

  it('reports git refusing a branch that another worktree has checked out', async () => {
    const { root, git } = repo();
    sh(root, 'worktree', 'add', join(tmp('linked'), 'wt'), 'feat/hero');

    const out = await git.switchBranch('feat/hero');

    expect(out.outcome).toBe(BranchOutcome.Failed);
    expect(out.text).toContain('already');
  });

  it('is not-repo in a plain folder', async () => {
    const dir = tmp('plain');

    expect((await gitBranches({ run: nodeGit(dir, ENV) }).view()).state).toBe(GitState.NotRepo);
  });
});
