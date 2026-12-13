import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BranchOutcome, GitState, PullDraft, PullPush, PullStatus, ToHost, ToView, type HostMessage, type ViewMessage } from '../messages';
import { memoryAccountStore } from './account';
import type { BridgeState } from './local-bridge/server';
import { nodeGit } from './node-git';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';
import { inspectSession } from './session';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();

function setup(openProject?: Platform['openProject'], extra: Partial<Platform> = {}) {
  const sent: ViewMessage[] = [];
  let handle: (m: HostMessage) => unknown = () => undefined;
  let bridge: BridgeState | null = null;
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'feega-session-branches-')));
  writeFileSync(join(dir, 'package.json'), '{}');
  writeFileSync(join(dir, 'hero.txt'), 'main\n');
  sh(dir, 'init', '-b', 'main');
  sh(dir, 'add', '-A');
  sh(dir, 'commit', '-m', 'first');
  sh(dir, 'switch', '-c', 'feat/hero');
  writeFileSync(join(dir, 'hero.txt'), 'hero\n');
  sh(dir, 'commit', '-am', 'Hero copy');
  sh(dir, 'switch', 'main');
  const platform = {
    version: '1',
    launcher: '',
    send: (m: ViewMessage) => sent.push(m),
    receive: (h: typeof handle) => void (handle = h),
    settings: () => ({}),
    stored: () => undefined,
    store: async () => undefined,
    log: () => undefined,
    account: memoryAccountStore(),
    onboarding: memoryOnboardingStore(),
    git: (root: string) => nodeGit(root, ENV),
    openProject,
    ...extra,
    localBridge: async (_root: string, state: BridgeState) => ((bridge = state), { host: '127.0.0.1', port: 1, token: 't', close: async () => undefined })
  } as unknown as Platform;
  inspectSession(platform, dir);
  const view = () => (sent.filter((m) => m.kind === ToView.GitBranches).at(-1) as Extract<ViewMessage, { kind: ToView.GitBranches }>).view;
  const pull = () => (sent.filter((m) => m.kind === ToView.GitPull).at(-1) as Extract<ViewMessage, { kind: ToView.GitPull }>).view;
  const result = () => sent.filter((m) => m.kind === ToView.GitBranchResult).at(-1) as Extract<ViewMessage, { kind: ToView.GitBranchResult }>;

  return { dir, view, pull, result, sent, send: (m: HostMessage) => handle(m), agent: () => bridge!.git! };
}

describe('the branch panel through the session', () => {
  it('answers the branch view', async () => {
    const { send, view } = setup();

    await send({ kind: ToHost.GitBranches });

    expect(view()).toMatchObject({ state: GitState.Ready, branch: 'main', dirty: 0 });
    expect(view().branches.map((b) => b.name).sort()).toEqual(['feat/hero', 'main']);
  });

  it('switches branch from the panel and the files change on disk', async () => {
    const { send, view, result, dir } = setup();

    await send({ kind: ToHost.GitSwitch, name: 'feat/hero' });

    expect(result()).toMatchObject({ outcome: BranchOutcome.Done, text: 'Switched to feat/hero.' });
    expect(view().branch).toBe('feat/hero');
    expect(readFileSync(join(dir, 'hero.txt'), 'utf8')).toBe('hero\n');
  });

  it('refuses from the panel when there are uncommitted changes, and the agent gets the same refusal', async () => {
    const { send, result, dir, agent } = setup();
    writeFileSync(join(dir, 'hero.txt'), 'unsaved\n');

    await send({ kind: ToHost.GitSwitch, name: 'feat/hero' });
    const viaAgent = await agent().switchBranch('feat/hero');

    expect(result()).toEqual({ kind: ToView.GitBranchResult, outcome: BranchOutcome.Dirty, text: 'Commit your 1 change first, then switch branch.' });
    expect(viaAgent).toEqual({ outcome: BranchOutcome.Dirty, text: 'Commit your 1 change first, then switch branch.' });
    expect(readFileSync(join(dir, 'hero.txt'), 'utf8')).toBe('unsaved\n');
  });

  it('creates a branch and checks out a commit', async () => {
    const { send, view, dir } = setup();

    await send({ kind: ToHost.GitBranchNew, name: 'fresh' });
    expect(view().branch).toBe('fresh');

    await send({ kind: ToHost.GitCheckoutCommit, sha: sh(dir, 'rev-parse', 'HEAD') });
    expect(view()).toMatchObject({ branch: null });
    expect(view().detached).toBeTruthy();
  });

  it('opens a worktree through the host', async () => {
    const opened: string[] = [];
    const { send, view, result, dir } = setup(async (path) => void opened.push(path));
    const linked = join(realpathSync(mkdtempSync(join(tmpdir(), 'feega-wt-'))), 'wt');
    sh(dir, 'worktree', 'add', linked, 'feat/hero');

    await send({ kind: ToHost.GitBranches });
    expect(view().canOpenWorktree).toBe(true);
    await send({ kind: ToHost.GitOpenWorktree, path: linked });

    expect(result().outcome).toBe(BranchOutcome.Done);
    expect(opened).toEqual([linked]);
  });

  it('moves uncommitted changes to a new branch from the panel and for the agent', async () => {
    const { send, view, result, dir, agent } = setup();
    writeFileSync(join(dir, 'hero.txt'), 'in progress\n');

    await send({ kind: ToHost.GitBranchFrom, name: 'wip/one' });

    expect(result()).toMatchObject({ outcome: BranchOutcome.Done, text: 'Moved your 1 change to wip/one. main is as it was.' });
    expect(view()).toMatchObject({ branch: 'wip/one', dirty: 1 });
    expect(await agent().branchFromCurrent('wip/two')).toEqual({ outcome: BranchOutcome.Done, text: 'Moved your 1 change to wip/two. wip/one is as it was.' });
    expect(readFileSync(join(dir, 'hero.txt'), 'utf8')).toBe('in progress\n');
  });

  it('says why there is no pull request without an origin remote, to the panel and to the agent', async () => {
    const { send, pull, agent } = setup();

    await send({ kind: ToHost.GitPullState });

    expect(pull()).toMatchObject({ status: PullStatus.Unsupported, reason: 'This repository has no origin remote. Add one with `git remote add origin <url>`.' });
    expect(await agent().pullState()).toEqual(pull());
  });

  it('creates a pull request through gh from the panel and shows the link, and opens it in the browser', async () => {
    const asked: string[] = [];
    const urls: string[] = [];
    const gh = () => async (args: string[]) => (asked.push(args.join(' ')), { code: 0, out: args[0] === 'pr' && args[1] === 'create' ? 'https://github.com/acme/shop/pull/5\n' : args[0] === 'pr' ? '[]' : '', err: '' });
    const { send, pull, result, dir } = setup(undefined, { gh, openExternal: (url: string) => void urls.push(url) });
    const bare = realpathSync(mkdtempSync(join(tmpdir(), 'feega-bare-')));
    sh(bare, 'init', '--bare', '-b', 'main');
    sh(dir, 'remote', 'add', 'origin', 'https://github.com/acme/shop.git');
    sh(dir, 'remote', 'set-url', '--push', 'origin', bare);
    sh(dir, 'push', 'origin', 'main');
    sh(dir, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');

    await send({ kind: ToHost.GitPullState });
    expect(pull()).toMatchObject({ status: PullStatus.Refused, reason: 'You are on main, the default branch. Create a branch to open a pull request.' });
    await send({ kind: ToHost.GitSwitch, name: 'feat/hero' });
    await send({ kind: ToHost.GitPullState });
    expect(pull()).toMatchObject({ status: PullStatus.Ready, base: 'main', pushed: false });

    await send({ kind: ToHost.GitPullCreate, base: 'main', title: 'Hero copy', body: '- Hero copy', draft: PullDraft.No, push: PullPush.Push });
    await send({ kind: ToHost.GitPullOpen, url: 'https://github.com/acme/shop/pull/5' });
    await send({ kind: ToHost.GitPullOpen, url: 'javascript:alert(1)' });

    expect(result()).toEqual({ kind: ToView.GitBranchResult, outcome: BranchOutcome.Done, text: 'Opened pull request: https://github.com/acme/shop/pull/5', url: 'https://github.com/acme/shop/pull/5' });
    expect(sh(bare, 'rev-parse', 'feat/hero')).toBe(sh(dir, 'rev-parse', 'HEAD'));
    expect(asked.some((call) => call.startsWith('pr create --repo acme/shop --base main --head feat/hero --title Hero copy'))).toBe(true);
    expect(urls).toEqual(['https://github.com/acme/shop/pull/5']);
  });
});
