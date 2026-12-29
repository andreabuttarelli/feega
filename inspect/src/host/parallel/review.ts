import { BranchOutcome, MergeMode, type TreeReview } from '../../messages';
import { unsavedRefOf } from '../agent-runs/unsaved-base';
import type { GitRun } from '../git-panel';
import { parseNumstat, parseTrees, type ParsedTree } from './tree-parse';

export type Result = { outcome: BranchOutcome; text: string };

const done = (text: string): Result => ({ outcome: BranchOutcome.Done, text });
const failed = (text: string): Result => ({ outcome: BranchOutcome.Failed, text });
const dirty = (text: string): Result => ({ outcome: BranchOutcome.Dirty, text });

const SHORT_SHA = 7;
const FATAL = /^(fatal|error): /;
const TRACKED_CHANGES = ['status', '--porcelain', '--untracked-files=no'];
const MERGE_ARGS: Record<MergeMode, string[]> = {
  [MergeMode.FastForward]: ['merge', '--ff-only'],
  [MergeMode.Commit]: ['merge', '--no-ff', '--no-edit']
};

const reasonOf = (err: string) => (err.split('\n').find((line) => line.trim()) ?? 'git failed').replace(FATAL, '').trim();

export function treeReview(git: GitRun) {
  const at = (path: string, args: string[]) => git(['-C', path, ...args]);

  async function trees(): Promise<ParsedTree[]> {
    return parseTrees((await git(['worktree', 'list', '--porcelain'])).out).filter((tree) => !tree.prunable);
  }

  const unsavedBaseOf = async (branch: string | null): Promise<string | null> => (branch ? (await git(['rev-parse', '-q', '--verify', unsavedRefOf(branch)])).out.trim() || null : null);

  const hasChanges = async (path: string) => (await at(path, TRACKED_CHANGES)).out.trim() !== '';

  async function show(base: string, path: string): Promise<TreeReview | null> {
    const tree = (await trees()).find((each) => each.path === path);
    if (!tree) {
      return null;
    }

    const ref = tree.branch ?? tree.head;
    const unsaved = await unsavedBaseOf(tree.branch);
    const fork = unsaved ?? (await git(['merge-base', base, ref])).out.trim();
    const files = parseNumstat((await at(path, ['diff', '--numstat', '--no-renames', fork])).out);
    const [behind, ahead] = (await git(['rev-list', '--left-right', '--count', `${base}...${ref}`, ...(unsaved ? [`^${unsaved}`] : [])])).out.trim().split(/\s+/).map(Number);
    const clean = !(await hasChanges(path));

    return { base, path, branch: tree.branch ?? ref.slice(0, SHORT_SHA), files, ahead: ahead ?? 0, behind: behind ?? 0, clean, canFastForward: behind === 0 && !unsaved };
  }

  async function merge(base: string, path: string, mode: MergeMode): Promise<Result> {
    const all = await trees();
    const primary = all[0];
    const tree = all.find((each) => each.path === path);
    if (!primary || !tree?.branch) {
      return failed('That worktree has no branch to merge.');
    }
    if (primary.branch !== base) {
      return failed(`The main worktree is on ${primary.branch ?? 'no branch'}, not ${base}. Switch it back to ${base} first.`);
    }
    if (tree.branch === base) {
      return failed(`${base} is the base itself.`);
    }
    if (await unsavedBaseOf(tree.branch)) {
      return failed(`${tree.branch} started from changes that were not committed, so a merge would bring those in too. Apply the work from its chat instead.`);
    }
    if (await hasChanges(primary.path)) {
      return dirty(`${base} has uncommitted changes. Commit or discard them, then merge.`);
    }
    if (await hasChanges(path)) {
      return dirty(`${tree.branch} has uncommitted changes that a merge would leave behind. Commit them first.`);
    }

    const merged = await at(primary.path, [...MERGE_ARGS[mode], tree.branch]);
    if (merged.code === 0) {
      return done(`Merged ${tree.branch} into ${base}.`);
    }

    await at(primary.path, ['merge', '--abort']);

    return failed(mode === MergeMode.FastForward ? `${base} moved since ${tree.branch} branched, so it cannot fast-forward. Use a merge commit.` : reasonOf(merged.err || merged.out));
  }

  async function discard(path: string, force: boolean): Promise<Result> {
    const all = await trees();
    const tree = all.find((each) => each.path === path);
    if (!tree || all[0]?.path === path) {
      return failed(all[0]?.path === path ? 'The main worktree cannot be discarded.' : `${path} is not a worktree of this project.`);
    }

    const primary = all[0].path;
    const gone = await at(primary, ['worktree', 'remove', ...(force ? ['--force'] : []), path]);
    if (gone.code !== 0) {
      return failed(force ? reasonOf(gone.err) : `${reasonOf(gone.err)}. Discard anyway to lose it.`);
    }
    if (!tree.branch) {
      return done('Removed the worktree.');
    }

    const branch = await at(primary, ['branch', force ? '-D' : '-d', tree.branch]);
    if (branch.code === 0) {
      await at(primary, ['update-ref', '-d', unsavedRefOf(tree.branch)]);

      return done(`Removed the worktree and deleted ${tree.branch}.`);
    }

    await at(primary, ['worktree', 'add', path, tree.branch]);

    return failed(`${tree.branch} has commits that are not merged. Discard anyway to lose them.`);
  }

  return { show, merge, discard };
}

export type TreeReviewer = ReturnType<typeof treeReview>;
