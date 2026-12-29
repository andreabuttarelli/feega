import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MergeMode, BranchOutcome } from '../../messages';
import { nodeGit } from '../node-git';
import { treeReview } from '../parallel/review';
import { ghHost } from './gh-host';
import { gitWorktrees } from './git-worktrees';
import { unsavedBase } from './unsaved-base';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

function repo(sub = '') {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'feega-unsaved-')));
  made.push(parent);
  const top = join(parent, 'site');
  const root = join(top, sub);
  mkdirSync(join(root, 'src'), { recursive: true });
  sh(top, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'src/a.txt'), 'a\n');
  writeFileSync(join(root, 'src/b.txt'), 'b\n');
  writeFileSync(join(root, 'src/gone.txt'), 'gone\n');
  writeFileSync(join(top, '.gitignore'), 'ignored.txt\n');
  sh(top, 'add', '-A');
  sh(top, 'commit', '-q', '-m', 'first');

  return { top, root, head: sh(top, 'rev-parse', 'HEAD') };
}

function midEdit(root: string) {
  writeFileSync(join(root, 'src/a.txt'), 'person\n');
  writeFileSync(join(root, 'src/new.txt'), 'person new\n');
  writeFileSync(join(root, 'src/b.txt'), 'staged\n');
  sh(root, 'add', 'src/b.txt');
  rmSync(join(root, 'src/gone.txt'));
  writeFileSync(join(root, 'ignored.txt'), 'ignored\n');
  writeFileSync(join(root, '.env'), 'KEY=1\n');
}

const stateOf = (top: string) => ({ status: sh(top, 'status', '--porcelain'), index: sh(top, 'ls-files', '-s'), head: sh(top, 'rev-parse', 'HEAD'), branch: sh(top, 'branch', '--show-current'), branches: sh(top, 'branch', '--list'), stash: sh(top, 'stash', 'list') });

async function copyOf(root: string, id = 'one') {
  const worktrees = gitWorktrees(root, ENV);
  const checkout = await worktrees.add(id, await unsavedBase(root));

  return { worktrees, checkout };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('an agent copy of a folder with unsaved work', () => {
  it.each(['', 'apps/web'])('holds the work as it is on disk and leaves the person untouched (project in "%s")', async (sub) => {
    const { top, root } = repo(sub);
    midEdit(root);
    const before = stateOf(top);

    const { checkout } = await copyOf(root);

    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('person\n');
    expect(readFileSync(join(checkout.dir, 'src/b.txt'), 'utf8')).toBe('staged\n');
    expect(readFileSync(join(checkout.dir, 'src/new.txt'), 'utf8')).toBe('person new\n');
    expect(['src/gone.txt', 'ignored.txt', '.env'].filter((path) => existsSync(join(checkout.dir, path)))).toEqual([]);
    expect({ ...stateOf(top), branches: before.branches }).toEqual(before);
    expect(readFileSync(join(root, '.env'), 'utf8')).toBe('KEY=1\n');
  });

  it('starts from the last commit when nothing is unsaved', async () => {
    const { root, head } = repo();

    expect(await unsavedBase(root)).toBe(head);
  });

  it('reports only what the agent changed, never the work of the person', async () => {
    const { root } = repo();
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/a.txt'), 'person\nagent\n');

    const delta = await worktrees.delta(checkout);

    expect(delta.map((one) => [one.path, one.before?.toString(), one.after?.toString()])).toEqual([['src/a.txt', 'person\n', 'person\nagent\n']]);
  });

  it('is nothing to keep when the agent changed nothing', async () => {
    const { root } = repo();
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);

    expect(await worktrees.held(checkout)).toBeNull();
    await worktrees.remove(checkout);
    expect(sh(root, 'for-each-ref', 'refs/feega')).toBe('');
  });

  it('is found again after a restart with the work of the agent only', async () => {
    const { root } = repo();
    midEdit(root);
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/agent.txt'), 'agent\n');
    await worktrees.delta(checkout);

    const { base: _lost, ...left } = checkout;
    const found = await gitWorktrees(root, ENV).held(left);

    expect((await worktrees.delta(found!)).map((one) => one.path)).toEqual(['src/agent.txt']);
  });

  it('keeps untracked project skills shared with the project', async () => {
    const { root } = repo();
    mkdirSync(join(root, '.claude/skills/mine'), { recursive: true });
    writeFileSync(join(root, '.claude/skills/mine/SKILL.md'), 'mine\n');
    midEdit(root);
    const { checkout } = await copyOf(root);

    writeFileSync(join(checkout.dir, '.claude/skills/mine/SKILL.md'), 'better\n');

    expect(readFileSync(join(root, '.claude/skills/mine/SKILL.md'), 'utf8')).toBe('better\n');
  });

  it('works beside a nested repository that has no commit', async () => {
    const { root } = repo();
    midEdit(root);
    mkdirSync(join(root, 'inner'));
    sh(join(root, 'inner'), 'init', '-q');
    writeFileSync(join(root, 'inner/x.txt'), 'x\n');

    const { checkout } = await copyOf(root);

    expect(readFileSync(join(checkout.dir, 'src/a.txt'), 'utf8')).toBe('person\n');
  });

  it('never leaves the computer as a pull request', async () => {
    const { top, root } = repo();
    const remote = join(top, '../remote.git');
    sh(top, 'init', '-q', '--bare', remote);
    sh(top, 'remote', 'add', 'origin', remote);
    midEdit(root);
    const { checkout } = await copyOf(root);
    const bin = join(top, '../bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho https://github.com/a/b/pull/1\n', { mode: 0o755 });

    const opened = await ghHost(root, { ...ENV, PATH: `${bin}:${process.env.PATH}` }).open(checkout, 'main', 'title', 'body');

    expect(opened.ok).toBe(false);
    expect(sh(remote, 'for-each-ref')).toBe('');
  });

  it('is not merged as a branch, which would bring back work the person threw away', async () => {
    const { top, root } = repo();
    writeFileSync(join(root, 'src/a.txt'), 'person\n');
    const { worktrees, checkout } = await copyOf(root);
    writeFileSync(join(checkout.dir, 'src/b.txt'), 'agent\n');
    await worktrees.delta(checkout);
    sh(top, 'checkout', '-q', '--', 'src/a.txt');
    const review = treeReview(nodeGit(top, ENV));

    expect((await review.show('main', checkout.home))?.files.map((file) => file.path)).toEqual(['src/b.txt']);
    expect((await review.merge('main', checkout.home, MergeMode.Commit)).outcome).toBe(BranchOutcome.Failed);
    expect(readFileSync(join(root, 'src/a.txt'), 'utf8')).toBe('a\n');
  });
});
