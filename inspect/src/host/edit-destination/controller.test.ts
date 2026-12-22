import { describe, expect, it } from 'vitest';
import type { Checkout, Delta, Leftover, Worktrees } from '../agent-runs/worktrees';
import { editDestination, type Saved } from './controller';
import { EditDestination, EditEnding, type EditView } from './destination';
import type { EditTrees, Merged, Opened, Probe } from './trees';

const HOME = '/w/.feega-worktrees';
const REPO: Probe = { git: true, branch: 'main', dirty: false };

type Options = { probe?: Probe; saved?: Saved; pending?: number; confirm?: boolean; found?: Leftover[]; addFails?: number; fallback?: EditDestination; merged?: Merged; opened?: Opened; ahead?: number };

function setup(options: Options = {}) {
  let probe = options.probe ?? REPO;
  const ids = ['aaaa', 'bbbb', 'cccc'];
  const told: string[] = [];
  const asked: string[] = [];
  const roots: (string | null)[] = [];
  const calls: string[] = [];
  const views: EditView[] = [];
  let found = options.found ?? [];
  let failures = options.addFails ?? 0;
  let saved = options.saved;

  const worktrees: Worktrees = {
    add: async (id) => {
      calls.push(`add ${id}`);
      if (failures-- > 0) {
        throw new Error('already exists');
      }
      const checkout: Checkout = { id, home: `${HOME}/${id}`, dir: `${HOME}/${id}`, branch: `feega/edit-${id}`, base: 'HEAD' };
      found = [...found, checkout];

      return checkout;
    },
    delta: async (): Promise<Delta[]> => [],
    remove: async (left) => void calls.push(`remove ${left.id}`),
    held: async () => null,
    ignored: async () => [],
    leftovers: async () => found
  };
  const trees: EditTrees = {
    probe: async () => probe,
    commitAll: async (tree) => void calls.push(`commit ${tree.branch}`),
    ahead: async () => options.ahead ?? 1,
    merge: async (tree) => (calls.push(`merge ${tree.branch}`), options.merged ?? { ok: true }),
    pullRequest: async (tree, base) => (calls.push(`pr ${tree.branch} into ${base}`), options.opened ?? { ok: true, url: 'https://github.com/o/r/pull/1' })
  };
  const opened: string[] = [];
  const destination = editDestination({
    trees,
    worktrees,
    stored: { load: () => saved, save: (next) => void (saved = next) },
    fallback: () => options.fallback ?? EditDestination.CurrentBranch,
    pending: async () => options.pending ?? 0,
    settle: async () => void calls.push('settle'),
    useRoot: async (dir) => void roots.push(dir),
    confirm: async (question) => (asked.push(question), options.confirm ?? true),
    notify: (text) => void told.push(text),
    open: (url) => void opened.push(url),
    post: (view) => void views.push(view),
    newId: () => ids.shift()!
  });

  return { destination, told, asked, roots, calls, views, opened, saved: () => saved, last: () => views.at(-1)!, setProbe: (next: Probe) => (probe = next) };
}

const leftover = (id: string): Leftover => ({ id, home: `${HOME}/${id}`, dir: `${HOME}/${id}`, branch: `feega/edit-${id}` });
const WORKTREE: Saved = { choice: EditDestination.Worktree, tree: { id: 'aaaa', base: 'main', pr: null } };

describe('edit destination', () => {
  it('sends edits to the current branch by default and creates nothing', async () => {
    const t = setup();

    await t.destination.resume();

    expect(t.last().choice).toBe(EditDestination.CurrentBranch);
    expect(t.last().where).toBe('main');
    expect(t.calls).toEqual([]);
    expect(t.roots).toEqual([]);
  });

  it('starts in a worktree on feega/edit-<id> when that is the default, and points the app at it', async () => {
    const t = setup({ fallback: EditDestination.Worktree });

    await t.destination.resume();

    expect(t.calls).toEqual(['add aaaa']);
    expect(t.roots).toEqual([`${HOME}/aaaa`]);
    expect(t.last().where).toBe('worktree feega/edit-aaaa');
    expect(t.saved()).toEqual({ choice: EditDestination.Worktree, tree: { id: 'aaaa', base: 'main', pr: null } });
  });

  it('keeps a project choice over the default', async () => {
    const t = setup({ fallback: EditDestination.Worktree, saved: { choice: EditDestination.CurrentBranch, tree: null } });

    await t.destination.resume();

    expect(t.last().choice).toBe(EditDestination.CurrentBranch);
    expect(t.calls).toEqual([]);
  });

  describe('where a worktree is not possible', () => {
    it('disables the option outside a git repository, with the reason, and refuses to switch', async () => {
      const t = setup({ probe: { git: false, branch: null, dirty: false } });
      await t.destination.resume();

      await t.destination.choose(EditDestination.Worktree);

      const option = t.last().options.find((o) => o.destination === EditDestination.Worktree)!;
      expect(option.reason).toMatch(/not a git repository/);
      expect(t.told.join()).toMatch(/not a git repository/);
      expect(t.calls).toEqual([]);
      expect(t.roots).toEqual([]);
      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
    });

    it('disables the option on a detached HEAD, because merge and pull request need a branch', async () => {
      const t = setup({ probe: { git: true, branch: null, dirty: false } });
      await t.destination.resume();

      await t.destination.choose(EditDestination.Worktree);

      expect(t.last().options.find((o) => o.destination === EditDestination.Worktree)!.reason).toMatch(/Check out a branch/);
      expect(t.calls).toEqual([]);
      expect(t.last().where).toBe('detached HEAD');
    });

    it('falls back to the current branch at startup when the default is a worktree but git is gone', async () => {
      const t = setup({ probe: { git: false, branch: null, dirty: false }, fallback: EditDestination.Worktree });

      await t.destination.resume();

      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
      expect(t.told.join()).toMatch(/not a git repository/);
    });
  });

  describe('a dirty working tree', () => {
    it('warns that uncommitted changes are not in the worktree, when switching and in the view', async () => {
      const t = setup({ probe: { ...REPO, dirty: true } });
      await t.destination.resume();
      expect(t.last().warning).toBeNull();

      await t.destination.choose(EditDestination.Worktree);

      expect(t.told.join()).toMatch(/uncommitted changes are not in the worktree/i);
      expect(t.last().warning).toMatch(/uncommitted changes are not in the worktree/i);
    });
  });

  describe('restart', () => {
    it('resumes the existing edit worktree instead of creating another', async () => {
      const t = setup({ saved: WORKTREE, found: [leftover('aaaa')] });

      await t.destination.resume();

      expect(t.calls).toEqual([]);
      expect(t.roots).toEqual([`${HOME}/aaaa`]);
      expect(t.last().tree).toEqual({ branch: 'feega/edit-aaaa', base: 'main', pr: null });
    });

    it('keeps a pending worktree reachable while edits go to the current branch', async () => {
      const t = setup({ saved: { choice: EditDestination.CurrentBranch, tree: { id: 'aaaa', base: 'main', pr: null } }, found: [leftover('aaaa')] });

      await t.destination.resume();

      expect(t.roots).toEqual([]);
      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
      expect(t.last().tree?.branch).toBe('feega/edit-aaaa');
    });

    it('drops a worktree whose folder is gone and says so', async () => {
      const t = setup({ saved: WORKTREE, found: [] });

      await t.destination.resume();

      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
      expect(t.last().tree).toBeNull();
      expect(t.told.join()).toMatch(/was removed/);
      expect(t.saved()).toEqual({ choice: EditDestination.CurrentBranch, tree: null });
    });

    it('adopts an edit worktree left by a crash when nothing was saved', async () => {
      const t = setup({ found: [leftover('zzzz')] });

      await t.destination.resume();

      expect(t.last().tree?.branch).toBe('feega/edit-zzzz');
      expect(t.calls).toEqual([]);
    });
  });

  it('retries with a new id when the branch or folder already exists', async () => {
    const t = setup({ addFails: 1 });
    await t.destination.resume();

    await t.destination.choose(EditDestination.Worktree);

    expect(t.calls).toEqual(['add aaaa', 'add bbbb']);
    expect(t.last().where).toBe('worktree feega/edit-bbbb');
  });

  it('reports a worktree that cannot be created and stays on the current branch', async () => {
    const t = setup({ addFails: 3 });
    await t.destination.resume();

    await t.destination.choose(EditDestination.Worktree);

    expect(t.told.join()).toMatch(/Could not create the worktree: already exists/);
    expect(t.last().choice).toBe(EditDestination.CurrentBranch);
    expect(t.roots).toEqual([]);
  });

  describe('switching with pending edits', () => {
    it('asks first, says nothing moves, and does not switch when declined', async () => {
      const t = setup({ pending: 3, confirm: false });
      await t.destination.resume();

      await t.destination.choose(EditDestination.Worktree);

      expect(t.asked[0]).toMatch(/3 edits stay in main/);
      expect(t.asked[0]).toMatch(/Nothing is moved/);
      expect(t.calls).toEqual([]);
      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
    });

    it('switches when accepted and leaves the worktree pending when switching back', async () => {
      const t = setup({ pending: 2 });
      await t.destination.resume();
      await t.destination.choose(EditDestination.Worktree);

      await t.destination.choose(EditDestination.CurrentBranch);

      expect(t.roots).toEqual([`${HOME}/aaaa`, null]);
      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
      expect(t.last().tree?.branch).toBe('feega/edit-aaaa');
      expect(t.calls.filter((c) => c.startsWith('remove'))).toEqual([]);
    });

    it('does not ask when nothing is pending', async () => {
      const t = setup();
      await t.destination.resume();

      await t.destination.choose(EditDestination.Worktree);

      expect(t.asked).toEqual([]);
    });
  });

  describe('merge', () => {
    it('commits the worktree, merges it, removes it and returns to the current branch', async () => {
      const t = setup({ fallback: EditDestination.Worktree });
      await t.destination.resume();

      await t.destination.end(EditEnding.Merge);

      expect(t.calls).toEqual(['add aaaa', 'settle', 'commit feega/edit-aaaa', 'merge feega/edit-aaaa', 'remove aaaa']);
      expect(t.roots).toEqual([`${HOME}/aaaa`, null]);
      expect(t.last().tree).toBeNull();
      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
      expect(t.told.join()).toMatch(/Merged feega\/edit-aaaa into main/);
    });

    it('does not settle the session when edits are going to the current branch', async () => {
      const t = setup({ saved: { choice: EditDestination.CurrentBranch, tree: { id: 'aaaa', base: 'main', pr: null } }, found: [leftover('aaaa')] });
      await t.destination.resume();

      await t.destination.end(EditEnding.Merge);

      expect(t.calls).not.toContain('settle');
      expect(t.calls).toContain('merge feega/edit-aaaa');
    });

    it('stops on a conflict, reports it and leaves the worktree and the app where they were', async () => {
      const t = setup({ fallback: EditDestination.Worktree, merged: { ok: false, reason: 'Merge conflict in a.txt. Nothing was merged and your branch is as it was.', conflicts: ['a.txt'] } });
      await t.destination.resume();

      await t.destination.end(EditEnding.Merge);

      expect(t.told.join()).toMatch(/Merge conflict in a\.txt/);
      expect(t.calls.some((c) => c.startsWith('remove'))).toBe(false);
      expect(t.roots).toEqual([`${HOME}/aaaa`]);
      expect(t.last().tree?.branch).toBe('feega/edit-aaaa');
      expect(t.last().choice).toBe(EditDestination.Worktree);
    });

    it('refuses on a detached HEAD and keeps the worktree', async () => {
      const t = setup({ fallback: EditDestination.Worktree });
      await t.destination.resume();
      t.setProbe({ git: true, branch: null, dirty: false });

      await t.destination.end(EditEnding.Merge);

      expect(t.told.join()).toMatch(/Check out a branch/);
      expect(t.calls).not.toContain('merge feega/edit-aaaa');
      expect(t.last().tree).not.toBeNull();
    });

    it('drops an untouched worktree without merging', async () => {
      const t = setup({ fallback: EditDestination.Worktree, ahead: 0 });
      await t.destination.resume();

      await t.destination.end(EditEnding.Merge);

      expect(t.calls).not.toContain('merge feega/edit-aaaa');
      expect(t.calls).toContain('remove aaaa');
      expect(t.told.join()).toMatch(/no edits to merge/i);
    });
  });

  describe('pull request', () => {
    it('pushes, opens the pull request, keeps the worktree and remembers the link', async () => {
      const t = setup({ fallback: EditDestination.Worktree });
      await t.destination.resume();

      await t.destination.end(EditEnding.PullRequest);

      expect(t.calls).toContain('pr feega/edit-aaaa into main');
      expect(t.opened).toEqual(['https://github.com/o/r/pull/1']);
      expect(t.last().tree?.pr).toBe('https://github.com/o/r/pull/1');
      expect(t.saved()?.tree?.pr).toBe('https://github.com/o/r/pull/1');
    });

    it('reports why it failed, such as gh missing, and keeps the worktree', async () => {
      const reason = 'The GitHub CLI (gh) is not installed. Install it from cli.github.com, or push the branch yourself.';
      const t = setup({ fallback: EditDestination.Worktree, opened: { ok: false, reason } });
      await t.destination.resume();

      await t.destination.end(EditEnding.PullRequest);

      expect(t.told.join()).toContain(reason);
      expect(t.last().tree?.pr).toBeNull();
      expect(t.opened).toEqual([]);
    });
  });

  describe('discard', () => {
    it('removes the worktree and branch and goes back to the current branch', async () => {
      const t = setup({ fallback: EditDestination.Worktree });
      await t.destination.resume();

      await t.destination.end(EditEnding.Discard);

      expect(t.roots).toEqual([`${HOME}/aaaa`, null]);
      expect(t.calls.at(-1)).toBe('remove aaaa');
      expect(t.last().choice).toBe(EditDestination.CurrentBranch);
      expect(t.saved()).toEqual({ choice: EditDestination.CurrentBranch, tree: null });
    });
  });

  it('says there is nothing to end when no worktree exists', async () => {
    const t = setup();
    await t.destination.resume();

    await t.destination.end(EditEnding.Merge);

    expect(t.told.join()).toMatch(/no edit worktree/i);
  });

  describe('while it works', () => {
    it('shows what it is doing and ignores a second request until the first is done', async () => {
      const t = setup();
      await t.destination.resume();

      await Promise.all([t.destination.choose(EditDestination.Worktree), t.destination.choose(EditDestination.Worktree)]);

      expect(t.calls.filter((c) => c.startsWith('add'))).toHaveLength(1);
      expect(t.views.some((v) => v.busy?.label === 'Creating worktree…')).toBe(true);
      expect(t.last().busy).toBeNull();
    });

    it('puts a failure in the view so the menu can show it', async () => {
      const t = setup({ addFails: 3 });
      await t.destination.resume();

      await t.destination.choose(EditDestination.Worktree);

      expect(t.last().error).toMatch(/Could not create the worktree/);
      expect(t.last().busy).toBeNull();
    });

    it('clears the failure when the next action starts', async () => {
      const t = setup({ addFails: 3 });
      await t.destination.resume();
      await t.destination.choose(EditDestination.Worktree);

      await t.destination.choose(EditDestination.Worktree);

      expect(t.views.at(-2)?.error).toBeNull();
    });
  });
});
