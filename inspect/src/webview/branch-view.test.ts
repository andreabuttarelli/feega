import { describe, expect, it } from 'vitest';
import { GitState, type BranchRow, type BranchView, type CommitRow, type WorktreeRow } from '../messages';
import { commitLine, dirtyLabel, filterBranches, newBranchName, triggerOf, worktreeLabel } from './branch-view';

const READY: BranchView = { state: GitState.Ready, branch: 'main', detached: null, dirty: 0, branches: [], worktrees: [], commits: [], canOpenWorktree: true };
const ROWS: BranchRow[] = [
  { name: 'main', current: true, at: 3 },
  { name: 'feat/hero-copy', current: false, at: 2 },
  { name: 'fix/Nav-bug', current: false, at: 1 }
];
const NOW = 10 * 60_000;

describe('the top bar label', () => {
  it('shows the branch', () => {
    expect(triggerOf(READY)).toEqual({ text: 'main', detached: false, dirty: false });
  });

  it('shows the short hash when HEAD is detached', () => {
    expect(triggerOf({ ...READY, branch: null, detached: 'abc1234' })).toEqual({ text: 'abc1234', detached: true, dirty: false });
  });

  it('marks a dirty tree', () => {
    expect(triggerOf({ ...READY, dirty: 3 })?.dirty).toBe(true);
  });

  it('shows nothing when this folder has no git', () => {
    for (const state of [GitState.Off, GitState.NoGit, GitState.NotRepo]) {
      expect(triggerOf({ ...READY, state })).toBeNull();
    }
  });
});

describe('the branch filter', () => {
  it('keeps the recent-first order and matches anywhere, ignoring case', () => {
    expect(filterBranches(ROWS, '').map((row) => row.name)).toEqual(['main', 'feat/hero-copy', 'fix/Nav-bug']);
    expect(filterBranches(ROWS, 'NAV').map((row) => row.name)).toEqual(['fix/Nav-bug']);
    expect(filterBranches(ROWS, ' hero ').map((row) => row.name)).toEqual(['feat/hero-copy']);
    expect(filterBranches(ROWS, 'zzz')).toEqual([]);
  });
});

describe('the new branch name', () => {
  it('offers the typed filter as the name to create, unless a branch has it', () => {
    expect(newBranchName(ROWS, 'feat/nav')).toBe('feat/nav');
    expect(newBranchName(ROWS, 'main')).toBeNull();
    expect(newBranchName(ROWS, '  ')).toBeNull();
  });
});

describe('commit lines', () => {
  const commit: CommitRow = { sha: 'aaaaaaa1', short: 'aaaaaaa', subject: 'Fix hero', author: 'Ana', at: 0 };

  it('says message, author and how long ago', () => {
    expect(commitLine({ ...commit, at: (NOW - 5 * 60_000) / 1000 }, NOW)).toEqual({ subject: 'Fix hero', meta: 'Ana · 5 min ago' });
    expect(commitLine({ ...commit, at: (NOW - 10_000) / 1000 }, NOW).meta).toBe('Ana · just now');
  });
});

describe('worktree rows', () => {
  const tree = (patch: Partial<WorktreeRow>): WorktreeRow => ({ path: '/work/app-hero', branch: 'feat/hero', current: false, ...patch });

  it('names the folder and its branch', () => {
    expect(worktreeLabel(tree({}))).toEqual({ folder: 'app-hero', branch: 'feat/hero' });
    expect(worktreeLabel(tree({ branch: null }))).toEqual({ folder: 'app-hero', branch: 'detached HEAD' });
  });
});

describe('the dirty label', () => {
  it('counts changes', () => {
    expect(dirtyLabel(0)).toBe('No uncommitted changes');
    expect(dirtyLabel(1)).toBe('1 uncommitted change');
    expect(dirtyLabel(4)).toBe('4 uncommitted changes');
  });
});
