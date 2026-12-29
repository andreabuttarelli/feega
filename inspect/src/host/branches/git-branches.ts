import { BranchOutcome, GitState, type BranchRow, type BranchView, type CommitRow, type WorktreeRow } from '../../messages';
import { GIT_DISABLED, GIT_MISSING, type GitRun } from '../git-panel';
import { parseStatus } from '../git-status';
import { BranchAction, POLICY, WhenDirty, WhenWorking } from './branch-policy';
import { switchGate, type SwitchGate } from './switch-gate';

export type OpenFolder = (path: string) => Promise<unknown>;

export type Outcome = { outcome: BranchOutcome; text: string };

type Ports = { run: GitRun; open?: OpenFolder; working?: (caller?: string) => boolean; gate?: SwitchGate };

type Head = { branch: string | null; detached: string | null; dirty: number };

const FIELD = '\x1f';
const COMMIT_LIMIT = 20;
const STATUS_ARGS = ['status', '--porcelain=v2', '-z', '--branch', '--untracked-files=all'];
const BRANCH_ARGS = ['for-each-ref', '--sort=-committerdate', `--format=%(refname:short)%1f%(committerdate:unix)`, 'refs/heads'];
const LOG_ARGS = ['log', '-n', String(COMMIT_LIMIT), '--format=%H%x1f%h%x1f%an%x1f%ct%x1f%s'];
const COMMIT_ID = /^[0-9a-f]{7,40}$/i;
const WORKTREE = 'worktree ';
const BRANCH_REF = 'branch refs/heads/';
const FEEGA_OWN = /(^|\/)\.feega\//;
const FATAL = /^(fatal|error): /;

const done = (text: string): Outcome => ({ outcome: BranchOutcome.Done, text });
const failed = (text: string): Outcome => ({ outcome: BranchOutcome.Failed, text });

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const reasonOf = (err: string) => (err.split('\n').find((line) => line.trim()) ?? 'git failed').replace(FATAL, '').trim();

const lines = (out: string) => out.split('\n').filter(Boolean);

const parseBranches = (out: string, current: string | null): BranchRow[] =>
  lines(out).map((line) => {
    const [name, at] = line.split(FIELD);

    return { name, current: name === current, at: Number(at) };
  });

const parseWorktrees = (out: string, here: string): WorktreeRow[] =>
  out
    .split('\n\n')
    .map((block) => lines(block))
    .filter((block) => block.length)
    .map((block) => {
      const path = block.find((line) => line.startsWith(WORKTREE))?.slice(WORKTREE.length) ?? '';
      const branch = block.find((line) => line.startsWith(BRANCH_REF))?.slice(BRANCH_REF.length) ?? null;

      return { path, branch, current: path === here };
    });

const parseCommits = (out: string): CommitRow[] =>
  lines(out).map((line) => {
    const [sha, short, author, at, subject] = line.split(FIELD);

    return { sha, short, subject, author, at: Number(at) };
  });

export function gitBranches({ run, open, working, gate = switchGate() }: Ports) {
  async function head(): Promise<Head> {
    const status = parseStatus((await run(STATUS_ARGS)).out);
    const detached = status.branch ? null : (await run(['rev-parse', '--short', 'HEAD'])).out.trim() || null;

    return { branch: status.branch, detached, dirty: status.paths.filter((path) => !FEEGA_OWN.test(path)).length };
  }

  const branches = async (current: string | null) => parseBranches((await run(BRANCH_ARGS)).out, current);

  const worktrees = async () => parseWorktrees((await run(['worktree', 'list', '--porcelain'])).out, (await run(['rev-parse', '--show-toplevel'])).out.trim());

  const commits = async () => parseCommits((await run(LOG_ARGS)).out);

  const nowAt = ({ branch, detached }: Head) => branch ?? detached ?? 'HEAD';

  async function view(): Promise<BranchView> {
    const probe = await run(['rev-parse', '--show-prefix']);
    const empty = (state: GitState): BranchView => ({ state, branch: null, detached: null, dirty: 0, branches: [], worktrees: [], commits: [], canOpenWorktree: false });
    if (probe.code === GIT_DISABLED) {
      return empty(GitState.Off);
    }
    if (probe.code === GIT_MISSING) {
      return empty(GitState.NoGit);
    }
    if (probe.code !== 0) {
      return empty(GitState.NotRepo);
    }
    const here = await head();
    const [listed, trees, log] = await Promise.all([branches(here.branch), worktrees(), commits()]);

    return { state: GitState.Ready, ...here, branches: listed, worktrees: trees, commits: log, canOpenWorktree: Boolean(open) };
  }

  async function refusal(action: BranchAction): Promise<Outcome | null> {
    const row = POLICY[action];
    if (row.whenDirty === WhenDirty.Allowed) {
      return null;
    }
    const { dirty } = await head();

    return dirty ? { outcome: BranchOutcome.Dirty, text: row.refusal.replace('{n}', plural(dirty, 'change')) } : null;
  }

  async function moved(args: string[], text: string): Promise<Outcome> {
    const result = await run(args);

    return result.code === 0 ? done(text) : failed(reasonOf(result.err || result.out));
  }

  const busy = (action: BranchAction, caller?: string): Outcome | null => {
    const row = POLICY[action];
    if (row.whenWorking === WhenWorking.Allowed || !working?.(caller)) {
      return null;
    }

    return { outcome: BranchOutcome.Dirty, text: row.busyRefusal };
  };

  async function switchBranch(name: string, caller?: string): Promise<Outcome> {
    const refused = await refusal(BranchAction.Switch);
    if (refused) {
      return refused;
    }
    const known = await branches(null);
    if (!known.some((row) => row.name === name)) {
      return failed(`No branch named ${name}.`);
    }

    return gate.hold(async () => {
      const refusedBusy = busy(BranchAction.Switch, caller);

      return refusedBusy ?? moved(['switch', name], `Switched to ${name}.`);
    });
  }

  async function createBranch(raw: string): Promise<Outcome> {
    const name = raw.trim();
    if (!name) {
      return failed('Type a name for the branch.');
    }
    if ((await run(['check-ref-format', '--branch', name])).code !== 0) {
      return failed(`${name} is not a valid branch name.`);
    }
    if ((await branches(null)).some((row) => row.name === name)) {
      return failed(`A branch named ${name} already exists.`);
    }
    const from = nowAt(await head());

    return gate.hold(() => moved(['switch', '-c', name], `Created ${name} from ${from} and switched to it.`));
  }

  async function checkoutCommit(sha: string, caller?: string): Promise<Outcome> {
    const refused = await refusal(BranchAction.CheckoutCommit);
    if (refused) {
      return refused;
    }
    if (!COMMIT_ID.test(sha) || (await run(['rev-parse', '--verify', '--quiet', `${sha}^{commit}`])).code !== 0) {
      return failed(`${sha} is not a commit of this repository.`);
    }

    return gate.hold(async () => {
      const refusedBusy = busy(BranchAction.CheckoutCommit, caller);

      return refusedBusy ?? moved(['switch', '--detach', sha], `HEAD is detached at ${sha}. Create a branch to keep new commits.`);
    });
  }

  async function openWorktree(path: string): Promise<Outcome> {
    if (!(await worktrees()).some((tree) => tree.path === path)) {
      return failed(`${path} is not a worktree of this repository.`);
    }
    if (!open) {
      return failed(`This editor cannot switch folders. Run \`npx feega\` in ${path}.`);
    }
    await open(path);

    return done(`Opening ${path}.`);
  }

  return { view, switchBranch, createBranch, checkoutCommit, openWorktree };
}

export type GitBranches = ReturnType<typeof gitBranches>;
