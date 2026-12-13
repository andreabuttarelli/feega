import { GitState, type BranchRow, type BranchView, type CommitRow, type WorktreeRow } from '../messages';
import { agoOf } from './page-trail';

export type Trigger = { text: string; detached: boolean; dirty: boolean };

const MS = 1000;
const PATH_SEPARATOR = /[\\/]/;
const DETACHED_BRANCH = 'detached HEAD';
const CLEAN = 'No uncommitted changes';

export function triggerOf(view: BranchView): Trigger | null {
  if (view.state !== GitState.Ready) {
    return null;
  }

  return { text: view.branch ?? view.detached ?? '', detached: view.branch === null, dirty: view.dirty > 0 };
}

export function filterBranches(rows: BranchRow[], query: string): BranchRow[] {
  const needle = query.trim().toLowerCase();

  return rows.filter((row) => row.name.toLowerCase().includes(needle));
}

export function newBranchName(rows: BranchRow[], query: string): string | null {
  const name = query.trim();

  return name && !rows.some((row) => row.name === name) ? name : null;
}

export const commitLine = (commit: CommitRow, now: number) => ({ subject: commit.subject, meta: `${commit.author} · ${agoOf(commit.at * MS, now)}` });

export const worktreeLabel = (tree: WorktreeRow) => ({ folder: tree.path.split(PATH_SEPARATOR).filter(Boolean).at(-1) ?? tree.path, branch: tree.branch ?? DETACHED_BRANCH });

export const dirtyLabel = (dirty: number) => (dirty === 0 ? CLEAN : `${dirty} uncommitted change${dirty === 1 ? '' : 's'}`);
