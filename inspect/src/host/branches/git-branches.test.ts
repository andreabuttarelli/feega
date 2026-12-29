import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState } from '../../messages';
import { GIT_MISSING, type GitOut, type GitRun } from '../git-panel';
import { BranchAction, POLICY, WhenDirty, WhenWorking } from './branch-policy';
import { gitBranches } from './git-branches';

const FS = '\x1f';
const OK: GitOut = { code: 0, out: '', err: '' };
const CLEAN = '# branch.oid abc\0# branch.head main\0';
const DIRTY = `${CLEAN}1 .M N... 100644 100644 100644 a b src/Hero.svelte\0? notes.txt\0`;
const FEEGA_ONLY = `${CLEAN}? .feega/agents/claude.json\0? landing/.feega/swarm.json\0`;
const DETACHED = '# branch.oid abc\0# branch.head (detached)\0';
const BRANCHES = `main${FS}1700000900\nfeat/hero${FS}1700000100\nold${FS}1600000000\n`;
const WORKTREES = 'worktree /work/app\nHEAD abc\nbranch refs/heads/main\n\nworktree /work/app-hero\nHEAD def\nbranch refs/heads/feat/hero\n\nworktree /work/app-detached\nHEAD 123\ndetached\n';
const LOG = `aaaaaaa1111${FS}aaaaaaa${FS}Ana${FS}1700000900${FS}Fix hero\nbbbbbbb2222${FS}bbbbbbb${FS}Bo${FS}1700000800${FS}Add nav\n`;

type Script = Record<string, Partial<GitOut>>;

function fake(status: string, extra: Script = {}) {
  const calls: string[] = [];
  const script: Script = {
    'rev-parse --show-prefix': { out: '\n' },
    'status --porcelain=v2 -z --branch --untracked-files=all': { out: status },
    'rev-parse --short HEAD': { out: 'abc1234\n' },
    'for-each-ref --sort=-committerdate --format=%(refname:short)%1f%(committerdate:unix) refs/heads': { out: BRANCHES },
    'worktree list --porcelain': { out: WORKTREES },
    'log -n 20 --format=%H%x1f%h%x1f%an%x1f%ct%x1f%s': { out: LOG },
    'check-ref-format --branch fresh': { out: 'fresh\n' },
    'switch -c fresh': {},
    'switch main': {},
    'switch feat/hero': {},
    'switch --detach aaaaaaa1111': {},
    'rev-parse --verify --quiet aaaaaaa1111^{commit}': { out: 'aaaaaaa1111\n' },
    ...extra
  };
  const run: GitRun = async (args) => {
    const key = args.join(' ');
    calls.push(key);
    const found = script[key];

    return found ? { ...OK, ...found } : { code: 1, out: '', err: `fatal: unexpected ${key}` };
  };
  const opened: string[] = [];
  const git = gitBranches({ run, open: async (path) => void opened.push(path) });
  const moved = () => calls.filter((call) => call.startsWith('switch'));

  return { git, calls, opened, moved };
}

describe('the safety table', () => {
  it('has a row for every action', () => {
    expect(Object.keys(POLICY).sort()).toEqual(Object.values(BranchAction).sort());
  });

  it('refuses exactly the actions that replace the files of this tree', () => {
    const refused = Object.values(BranchAction).filter((action) => POLICY[action].whenDirty === WhenDirty.Refused);

    expect(refused.sort()).toEqual([BranchAction.CheckoutCommit, BranchAction.Switch]);
  });

  it('refuses exactly the actions that replace the files of this tree while Feego works here', () => {
    const refused = Object.values(BranchAction).filter((action) => POLICY[action].whenWorking === WhenWorking.Refused);

    expect(refused.sort()).toEqual([BranchAction.CheckoutCommit, BranchAction.Switch]);
    expect(POLICY[BranchAction.Switch].busyRefusal).toBe("Feego is still working here. Try again when it's done.");
  });

  it.each([
    [BranchAction.Switch, (g: ReturnType<typeof fake>['git']) => g.switchBranch('main')],
    [BranchAction.CheckoutCommit, (g: ReturnType<typeof fake>['git']) => g.checkoutCommit('aaaaaaa1111')],
    [BranchAction.Create, (g: ReturnType<typeof fake>['git']) => g.createBranch('fresh')],
    [BranchAction.OpenWorktree, (g: ReturnType<typeof fake>['git']) => g.openWorktree('/work/app-hero')]
  ])('%s on a dirty tree follows its row', async (action, act) => {
    const { git, moved, opened } = fake(DIRTY);

    const out = await act(git);

    if (POLICY[action].whenDirty === WhenDirty.Refused) {
      expect(out).toEqual({ outcome: BranchOutcome.Dirty, text: POLICY[action].refusal.replace('{n}', '2 changes') });
      expect(moved()).toEqual([]);
      return;
    }
    expect(out.outcome).toBe(BranchOutcome.Done);
    expect(moved().length + opened.length).toBe(1);
  });

  it.each([
    [BranchAction.Switch, (g: ReturnType<typeof fake>['git']) => g.switchBranch('main')],
    [BranchAction.CheckoutCommit, (g: ReturnType<typeof fake>['git']) => g.checkoutCommit('aaaaaaa1111')]
  ])('%s on a clean tree goes through', async (_action, act) => {
    const { git, moved } = fake(CLEAN);

    expect((await act(git)).outcome).toBe(BranchOutcome.Done);
    expect(moved().length).toBe(1);
  });

  it('does not count Feega own files as changes', async () => {
    const { git, moved } = fake(FEEGA_ONLY);

    expect((await git.switchBranch('main')).outcome).toBe(BranchOutcome.Done);
    expect(moved().length).toBe(1);
    expect((await git.view()).dirty).toBe(0);
  });

  it('never forces, stashes, resets or deletes', async () => {
    const { git, calls } = fake(CLEAN);

    await git.switchBranch('main');
    await git.createBranch('fresh');
    await git.checkoutCommit('aaaaaaa1111');
    await git.view();

    expect(calls.filter((call) => /--force|-f\b|-C\b|stash|reset|clean|branch -[dD]|worktree (remove|prune)/.test(call))).toEqual([]);
  });
});

describe('view', () => {
  it('shows the branch, the dirty count, recent branches first, worktrees and commits', async () => {
    const { git } = fake(DIRTY);

    const view = await git.view();

    expect(view).toMatchObject({ state: GitState.Ready, branch: 'main', detached: null, dirty: 2 });
    expect(view.branches).toEqual([
      { name: 'main', current: true, at: 1700000900 },
      { name: 'feat/hero', current: false, at: 1700000100 },
      { name: 'old', current: false, at: 1600000000 }
    ]);
    expect(view.worktrees).toEqual([
      { path: '/work/app', branch: 'main', current: false },
      { path: '/work/app-hero', branch: 'feat/hero', current: false },
      { path: '/work/app-detached', branch: null, current: false }
    ]);
    expect(view.commits[0]).toEqual({ sha: 'aaaaaaa1111', short: 'aaaaaaa', subject: 'Fix hero', author: 'Ana', at: 1700000900 });
    expect(view.canOpenWorktree).toBe(true);
  });

  it('says the short hash when HEAD is detached', async () => {
    const { git } = fake(DETACHED);

    expect(await git.view()).toMatchObject({ branch: null, detached: 'abc1234', dirty: 0 });
  });

  it('marks the worktree this editor is in as current', async () => {
    const { git } = fake(CLEAN, { 'rev-parse --show-toplevel': { out: '/work/app-hero\n' } });

    expect((await git.view()).worktrees.map((w) => w.current)).toEqual([false, true, false]);
  });

  it('is not-repo outside a repository and no-git without git', async () => {
    expect((await fake(CLEAN, { 'rev-parse --show-prefix': { code: 128 } }).git.view()).state).toBe(GitState.NotRepo);
    expect((await fake(CLEAN, { 'rev-parse --show-prefix': { code: GIT_MISSING } }).git.view()).state).toBe(GitState.NoGit);
  });

  it('cannot open a worktree without a host that can', async () => {
    const run: GitRun = async () => OK;

    expect((await gitBranches({ run }).view()).canOpenWorktree).toBe(false);
  });
});

describe('switching', () => {
  it('refuses a branch that does not exist, without calling switch', async () => {
    const { git, moved } = fake(CLEAN);

    const out = await git.switchBranch('nope');

    expect(out).toEqual({ outcome: BranchOutcome.Failed, text: 'No branch named nope.' });
    expect(moved()).toEqual([]);
  });

  it('refuses a name that looks like an option', async () => {
    const { git, moved } = fake(CLEAN);

    expect((await git.switchBranch('--force')).outcome).toBe(BranchOutcome.Failed);
    expect(moved()).toEqual([]);
  });

  it('reports what git said when it refuses, such as a branch checked out in another worktree', async () => {
    const { git } = fake(CLEAN, { 'switch feat/hero': { code: 128, err: "fatal: 'feat/hero' is already used by worktree at '/work/app-hero'" } });

    expect(await git.switchBranch('feat/hero')).toEqual({ outcome: BranchOutcome.Failed, text: "'feat/hero' is already used by worktree at '/work/app-hero'" });
  });

  it('says which branch it moved to', async () => {
    expect(await fake(CLEAN).git.switchBranch('feat/hero')).toEqual({ outcome: BranchOutcome.Done, text: 'Switched to feat/hero.' });
  });
});

describe('creating a branch', () => {
  it('creates from the current HEAD and moves to it', async () => {
    const { git, calls } = fake(CLEAN);

    expect(await git.createBranch('fresh')).toEqual({ outcome: BranchOutcome.Done, text: 'Created fresh from main and switched to it.' });
    expect(calls).toContain('switch -c fresh');
  });

  it('names a detached HEAD by its hash', async () => {
    expect((await fake(DETACHED).git.createBranch('fresh')).text).toBe('Created fresh from abc1234 and switched to it.');
  });

  it('refuses an invalid name', async () => {
    const { git, moved } = fake(CLEAN, { 'check-ref-format --branch bad name': { code: 1 } });

    expect(await git.createBranch('bad name')).toEqual({ outcome: BranchOutcome.Failed, text: 'bad name is not a valid branch name.' });
    expect(moved()).toEqual([]);
  });

  it('refuses an empty name', async () => {
    expect((await fake(CLEAN).git.createBranch('  ')).text).toBe('Type a name for the branch.');
  });

  it('refuses a name that already exists', async () => {
    const { git, moved } = fake(CLEAN, { 'check-ref-format --branch main': { out: 'main\n' } });

    expect(await git.createBranch('main')).toEqual({ outcome: BranchOutcome.Failed, text: 'A branch named main already exists.' });
    expect(moved()).toEqual([]);
  });
});

describe('checking out a commit', () => {
  it('leaves a detached HEAD and says so', async () => {
    expect(await fake(CLEAN).git.checkoutCommit('aaaaaaa1111')).toEqual({ outcome: BranchOutcome.Done, text: 'HEAD is detached at aaaaaaa1111. Create a branch to keep new commits.' });
  });

  it('refuses something that is not a commit hash', async () => {
    const { git, moved } = fake(CLEAN);

    expect((await git.checkoutCommit('main; rm -rf')).outcome).toBe(BranchOutcome.Failed);
    expect((await git.checkoutCommit('--force')).outcome).toBe(BranchOutcome.Failed);
    expect(moved()).toEqual([]);
  });

  it('refuses a hash git does not know', async () => {
    const { git, moved } = fake(CLEAN, { 'rev-parse --verify --quiet deadbeef^{commit}': { code: 1 } });

    expect((await git.checkoutCommit('deadbeef')).outcome).toBe(BranchOutcome.Failed);
    expect(moved()).toEqual([]);
  });
});

describe('opening a worktree', () => {
  it('opens a worktree of this repository', async () => {
    const { git, opened } = fake(CLEAN);

    expect(await git.openWorktree('/work/app-hero')).toEqual({ outcome: BranchOutcome.Done, text: 'Opening /work/app-hero.' });
    expect(opened).toEqual(['/work/app-hero']);
  });

  it('refuses a path that is not a worktree of this repository', async () => {
    const { git, opened } = fake(CLEAN);

    expect((await git.openWorktree('/etc')).outcome).toBe(BranchOutcome.Failed);
    expect(opened).toEqual([]);
  });

  it('says so when the host cannot open another folder', async () => {
    const run: GitRun = async (args) => ({ code: 0, out: args[0] === 'worktree' ? WORKTREES : '', err: '' });

    expect(await gitBranches({ run }).openWorktree('/work/app-hero')).toEqual({ outcome: BranchOutcome.Failed, text: 'This editor cannot switch folders. Run `npx feega` in /work/app-hero.' });
  });
});
