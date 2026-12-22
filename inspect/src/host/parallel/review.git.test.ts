import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BranchOutcome, MergeMode } from '../../messages';
import { nodeGit } from '../node-git';
import { treeReview } from './review';

const ENV = { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();

function repo() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'feega-review-')));
  sh(root, 'init', '-b', 'main');
  writeFileSync(join(root, 'a.txt'), 'a\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-m', 'First');
  const shelf = join(root, '..', `${root.split('/').pop()}-wt`);
  mkdirSync(shelf);
  const tree = join(realpathSync(shelf), 'x');
  sh(root, 'worktree', 'add', '-b', 'feat/x', tree);
  writeFileSync(join(tree, 'b.txt'), 'b\nb\n');
  sh(tree, 'add', '-A');
  sh(tree, 'commit', '-m', 'Add b');

  return { root, tree, review: treeReview(nodeGit(root, ENV)) };
}

describe('treeReview', () => {
  it('counts the files the branch changes against the base', async () => {
    const { root, tree, review } = repo();
    const seen = await review.show('main', tree);

    expect(seen).toMatchObject({ branch: 'feat/x', ahead: 1, behind: 0, clean: true, canFastForward: true });
    expect(seen?.files).toEqual([{ path: 'b.txt', added: 2, removed: 0 }]);
    expect(root).toBeTruthy();
  });

  it('reads a detached checkout of a branch like the branch itself', async () => {
    const { root, review } = repo();
    const peeked = join(realpathSync(join(root, '..')), `${root.split('/').pop()}-peek`);
    sh(root, 'worktree', 'add', '--detach', peeked, 'feat/x');
    const seen = await review.show('main', peeked);

    expect(seen).toMatchObject({ ahead: 1, behind: 0 });
    expect(seen?.files).toEqual([{ path: 'b.txt', added: 2, removed: 0 }]);
  });

  it('lists the edits an agent has not committed yet', async () => {
    const { tree, review } = repo();
    writeFileSync(join(tree, 'a.txt'), 'a\nmore\n');
    const seen = await review.show('main', tree);

    expect(seen?.files).toEqual([
      { path: 'a.txt', added: 1, removed: 0 },
      { path: 'b.txt', added: 2, removed: 0 }
    ]);
  });

  it('fast-forwards the base', async () => {
    const { root, tree, review } = repo();
    const out = await review.merge('main', tree, MergeMode.FastForward);

    expect(out.outcome).toBe(BranchOutcome.Done);
    expect(readFileSync(join(root, 'b.txt'), 'utf8')).toBe('b\nb\n');
  });

  it('refuses a fast-forward once the base moved, and a merge commit still works', async () => {
    const { root, tree, review } = repo();
    writeFileSync(join(root, 'c.txt'), 'c\n');
    sh(root, 'add', '-A');
    sh(root, 'commit', '-m', 'Base moved');

    expect((await review.merge('main', tree, MergeMode.FastForward)).outcome).toBe(BranchOutcome.Failed);
    expect((await review.merge('main', tree, MergeMode.Commit)).outcome).toBe(BranchOutcome.Done);
    expect(existsSync(join(root, 'b.txt'))).toBe(true);
    expect(existsSync(join(root, 'c.txt'))).toBe(true);
  });

  it('will not merge while the base has uncommitted changes', async () => {
    const { root, tree, review } = repo();
    writeFileSync(join(root, 'a.txt'), 'dirty\n');

    expect((await review.merge('main', tree, MergeMode.FastForward)).outcome).toBe(BranchOutcome.Dirty);
  });

  it('keeps unmerged work unless discarding is forced', async () => {
    const { root, tree, review } = repo();

    expect((await review.discard(tree, false)).outcome).toBe(BranchOutcome.Failed);
    expect(existsSync(tree)).toBe(true);
    expect((await review.discard(tree, true)).outcome).toBe(BranchOutcome.Done);
    expect(existsSync(tree)).toBe(false);
    expect(sh(root, 'branch', '--list', 'feat/x')).toBe('');
  });

  it('discards a merged worktree without force', async () => {
    const { tree, review } = repo();
    await review.merge('main', tree, MergeMode.FastForward);

    expect((await review.discard(tree, false)).outcome).toBe(BranchOutcome.Done);
    expect(existsSync(tree)).toBe(false);
  });

  it('never discards the main worktree', async () => {
    const { root, review } = repo();

    expect((await review.discard(root, true)).outcome).toBe(BranchOutcome.Failed);
    expect(existsSync(root)).toBe(true);
  });
});
