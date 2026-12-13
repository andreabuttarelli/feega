import { GitState, PullRoute, type BranchRow, type BranchView, type CommitRow, type PullChecks, type PullExisting, type WorktreeRow } from '../messages';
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

const SUGGESTED_PREFIX = 'changes/';
const DATE_DIGITS = 2;

const two = (n: number) => String(n).padStart(DATE_DIGITS, '0');

export function suggestBranchName(now: Date, rows: BranchRow[]): string {
  const base = `${SUGGESTED_PREFIX}${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
  const taken = new Set(rows.map((row) => row.name));
  let name = base;
  for (let n = 2; taken.has(name); n += 1) {
    name = `${base}-${n}`;
  }

  return name;
}

export function checksLabel({ passing, failing, pending }: PullChecks): string {
  const parts = [passing && `${passing} passing`, failing && `${failing} failing`, pending && `${pending} pending`].filter(Boolean);

  return parts.length ? parts.join(' · ') : 'No checks';
}

const STATE_LABEL: Record<string, string> = { OPEN: 'Open', MERGED: 'Merged', CLOSED: 'Closed' };

export function pullLabel({ number, state, draft, checks }: PullExisting): string {
  return [`PR #${number}`, draft ? 'Draft' : (STATE_LABEL[state] ?? state), checksLabel(checks)].join(' · ');
}

const ROUTE_LABEL: Record<PullRoute, string> = {
  [PullRoute.Gh]: 'with the GitHub CLI',
  [PullRoute.Api]: 'with your team GitHub',
  [PullRoute.Url]: 'in your browser on GitHub'
};

export const routeLabel = (route: PullRoute): string => ROUTE_LABEL[route];

export enum Side {
  Right = 'right',
  Left = 'left'
}
