import { describe, expect, it } from 'vitest';
import { BranchOutcome, PullDraft, PullPush, PullRoute, PullStatus } from '../../messages';
import { GIT_MISSING, type GitOut, type GitRun } from '../git-panel';
import { pullRequests, type PullApi } from './pull-request';

const OK: GitOut = { code: 0, out: '', err: '' };
const CLEAN = '# branch.oid abc\n# branch.head feat/hero\n';
const DIRTY = `${CLEAN}1 .M N... 100644 100644 100644 a b src/Hero.svelte\n`;
const PR_URL = 'https://github.com/acme/shop/pull/7';
const LISTED = JSON.stringify([{ number: 7, url: PR_URL, state: 'OPEN', isDraft: false, statusCheckRollup: [{ status: 'COMPLETED', conclusion: 'SUCCESS' }, { status: 'COMPLETED', conclusion: 'FAILURE' }, { status: 'IN_PROGRESS', conclusion: '' }, { state: 'SUCCESS' }] }]);

type Script = Record<string, Partial<GitOut>>;

function runner(script: Script, calls: string[]): GitRun {
  return async (args) => {
    const key = args.join(' ');
    calls.push(key);
    const found = script[key];

    return found ? { ...OK, ...found } : { code: 1, out: '', err: `fatal: unexpected ${key}` };
  };
}

const gitScript = (extra: Script = {}): Script => ({
  'rev-parse --show-prefix': { out: '\n' },
  'branch --show-current': { out: 'feat/hero\n' },
  'remote get-url origin': { out: 'git@github.com:acme/shop.git\n' },
  'symbolic-ref --short refs/remotes/origin/HEAD': { out: 'origin/main\n' },
  'status --porcelain=v2 --branch --untracked-files=all': { out: CLEAN },
  'rev-parse --verify --quiet refs/remotes/origin/main': { out: 'abc\n' },
  'rev-list --count refs/remotes/origin/main..HEAD': { out: '2\n' },
  'rev-parse --verify --quiet refs/remotes/origin/feat/hero': { out: 'def\n' },
  'rev-list --count refs/remotes/origin/feat/hero..HEAD': { out: '0\n' },
  'for-each-ref --format=%(refname:short) refs/remotes/origin': { out: 'origin/HEAD\norigin/main\norigin/develop\n' },
  'log -1 --format=%s': { out: 'Add hero copy\n' },
  'log --reverse --format=%s refs/remotes/origin/main..HEAD': { out: 'Add nav\nAdd hero copy\n' },
  'push -u origin feat/hero': {},
  ...extra
});

const ghScript = (extra: Script = {}): Script => ({
  'auth status': {},
  'pr list --repo acme/shop --head feat/hero --state open --json number,url,state,isDraft,statusCheckRollup --limit 1': { out: '[]' },
  'pr create --repo acme/shop --base main --head feat/hero --title Add hero copy --body - Add nav\n- Add hero copy': { out: `${PR_URL}\n` },
  ...extra
});

type Rig = { git?: Script; gh?: Script | null; api?: Partial<PullApi> | null };

function rig({ git = gitScript(), gh = ghScript(), api = null }: Rig = {}) {
  const gitCalls: string[] = [];
  const ghCalls: string[] = [];
  const apiCalls: unknown[] = [];
  const opened: string[] = [];
  const fakeApi: PullApi | undefined = api ? { connected: async () => true, open: async (input) => (apiCalls.push(input), { url: PR_URL, number: 7 }), ...api } : undefined;
  const pulls = pullRequests({ run: runner(git, gitCalls), gh: gh ? runner(gh, ghCalls) : undefined, api: fakeApi, openUrl: (url) => void opened.push(url) });

  return { pulls, gitCalls, ghCalls, apiCalls, opened };
}

const FORM = { base: 'main', title: 'Add hero copy', body: '- Add nav\n- Add hero copy', draft: PullDraft.No, push: PullPush.Skip };

describe('the pull request state', () => {
  it('is ready with the last subject as title, the commit list as body and origin default as base', async () => {
    const { pulls } = rig();

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Ready, branch: 'feat/hero', base: 'main', bases: ['main', 'develop'], title: 'Add hero copy', body: '- Add nav\n- Add hero copy', pushed: true, dirty: 0, route: PullRoute.Gh });
  });

  it('refuses on the default branch, first of all', async () => {
    const { pulls } = rig({ git: gitScript({ 'branch --show-current': { out: 'main\n' }, 'rev-list --count refs/remotes/origin/main..HEAD': { out: '0\n' } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Refused, reason: 'You are on main, the default branch. Create a branch to open a pull request.' });
  });

  it('refuses a branch with no commits ahead of the base', async () => {
    const { pulls } = rig({ git: gitScript({ 'rev-list --count refs/remotes/origin/main..HEAD': { out: '0\n' } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Refused, reason: 'feat/hero has no commits ahead of main. Commit your changes first.' });
  });

  it('is ready but not pushed when origin lacks the branch', async () => {
    const { pulls } = rig({ git: gitScript({ 'rev-parse --verify --quiet refs/remotes/origin/feat/hero': { code: 1 } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Ready, pushed: false });
  });

  it('is not pushed when origin is behind the local commits', async () => {
    const { pulls } = rig({ git: gitScript({ 'rev-list --count refs/remotes/origin/feat/hero..HEAD': { out: '1\n' } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Ready, pushed: false });
  });

  it('shows the open pull request with its number, state and checks instead of the form', async () => {
    const { pulls } = rig({ gh: ghScript({ 'pr list --repo acme/shop --head feat/hero --state open --json number,url,state,isDraft,statusCheckRollup --limit 1': { out: LISTED } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Existing, existing: { number: 7, url: PR_URL, state: 'OPEN', draft: false, checks: { passing: 2, failing: 1, pending: 1 } } });
  });

  it('does not look for a pull request before the branch is pushed', async () => {
    const { pulls, ghCalls } = rig({ git: gitScript({ 'rev-parse --verify --quiet refs/remotes/origin/feat/hero': { code: 1 } }) });

    await pulls.view();

    expect(ghCalls.filter((call) => call.startsWith('pr list'))).toEqual([]);
  });

  it('counts the uncommitted changes the pull request will not include', async () => {
    const { pulls } = rig({ git: gitScript({ 'status --porcelain=v2 --branch --untracked-files=all': { out: DIRTY } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Ready, dirty: 1 });
  });

  it('is unsupported on a remote that is not GitHub, naming the reason', async () => {
    const { pulls } = rig({ git: gitScript({ 'remote get-url origin': { out: 'git@gitlab.com:acme/shop.git\n' } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Unsupported, reason: 'Pull requests from here need a GitHub remote. origin is git@gitlab.com:acme/shop.git.' });
  });

  it('is unsupported without an origin remote', async () => {
    const { pulls } = rig({ git: gitScript({ 'remote get-url origin': { code: 2 } }) });

    expect(await pulls.view()).toMatchObject({ status: PullStatus.Unsupported, reason: 'This repository has no origin remote. Add one with `git remote add origin <url>`.' });
  });

  it('refuses a detached HEAD', async () => {
    const { pulls } = rig({ git: gitScript({ 'branch --show-current': { out: '\n' } }) });

    expect((await pulls.view()).status).toBe(PullStatus.Refused);
  });

  it('is unsupported outside a repository', async () => {
    const { pulls } = rig({ git: gitScript({ 'rev-parse --show-prefix': { code: 128 } }) });

    expect((await pulls.view()).status).toBe(PullStatus.Unsupported);
  });

  it('falls back to main or master when origin has no HEAD', async () => {
    const { pulls } = rig({ git: gitScript({ 'symbolic-ref --short refs/remotes/origin/HEAD': { code: 128 } }) });

    expect((await pulls.view()).base).toBe('main');
  });
});

describe('choosing how to create it', () => {
  it('uses the gh CLI when it is installed and signed in', async () => {
    const { pulls } = rig({ api: {} });

    expect((await pulls.view()).route).toBe(PullRoute.Gh);
  });

  it('uses the connected GitHub of the team when gh is missing', async () => {
    const { pulls } = rig({ gh: { 'auth status': { code: GIT_MISSING } }, api: {} });

    expect((await pulls.view()).route).toBe(PullRoute.Api);
  });

  it('uses the connected GitHub of the team when gh is not signed in', async () => {
    const { pulls } = rig({ gh: { 'auth status': { code: 1 } }, api: {} });

    expect((await pulls.view()).route).toBe(PullRoute.Api);
  });

  it('opens the browser when neither gh nor a connection is there', async () => {
    const { pulls } = rig({ gh: null, api: { connected: async () => false } });

    expect((await pulls.view()).route).toBe(PullRoute.Url);
  });

  it('opens the browser when there is no team API at all', async () => {
    const { pulls } = rig({ gh: null });

    expect((await pulls.view()).route).toBe(PullRoute.Url);
  });
});

describe('creating the pull request', () => {
  it('runs gh pr create and answers with the link', async () => {
    const { pulls, ghCalls } = rig();

    expect(await pulls.create(FORM)).toEqual({ outcome: BranchOutcome.Done, text: `Opened pull request: ${PR_URL}`, url: PR_URL });
    expect(ghCalls.at(-1)).toBe('pr create --repo acme/shop --base main --head feat/hero --title Add hero copy --body - Add nav\n- Add hero copy');
  });

  it('passes --draft when asked', async () => {
    const { pulls, ghCalls } = rig({ gh: ghScript({ 'pr create --repo acme/shop --base main --head feat/hero --title Add hero copy --body - Add nav\n- Add hero copy --draft': { out: `${PR_URL}\n` } }) });

    expect((await pulls.create({ ...FORM, draft: PullDraft.Yes })).outcome).toBe(BranchOutcome.Done);
    expect(ghCalls.at(-1)).toMatch(/--draft$/);
  });

  it('goes through the team GitHub when gh is not there', async () => {
    const { pulls, apiCalls } = rig({ gh: null, api: {} });

    expect(await pulls.create(FORM)).toEqual({ outcome: BranchOutcome.Done, text: `Opened pull request #7: ${PR_URL}`, url: PR_URL });
    expect(apiCalls).toEqual([{ repo: 'acme/shop', head: 'feat/hero', base: 'main', title: 'Add hero copy', body: '- Add nav\n- Add hero copy', draft: PullDraft.No }]);
  });

  it('opens the compare page in the browser as the last resort', async () => {
    const { pulls, opened } = rig({ gh: null });

    const out = await pulls.create(FORM);

    expect(out.outcome).toBe(BranchOutcome.Done);
    expect(out.url).toMatch(/^https:\/\/github\.com\/acme\/shop\/compare\/main\.\.\.feat\/hero\?expand=1&title=Add%20hero%20copy&body=/);
    expect(opened).toEqual([out.url]);
  });

  it('says what the API or gh said when it fails', async () => {
    const { pulls } = rig({ gh: ghScript({ 'pr create --repo acme/shop --base main --head feat/hero --title Add hero copy --body - Add nav\n- Add hero copy': { code: 1, err: 'GraphQL: Resource not accessible' } }) });

    expect(await pulls.create(FORM)).toEqual({ outcome: BranchOutcome.Failed, text: 'GraphQL: Resource not accessible' });
  });

  it('reports a failing team API', async () => {
    const { pulls } = rig({ gh: null, api: { open: async () => Promise.reject(new Error('GitHub refused')) } });

    expect(await pulls.create(FORM)).toEqual({ outcome: BranchOutcome.Failed, text: 'GitHub refused' });
  });

  it('refuses on the default branch without calling anything', async () => {
    const { pulls, ghCalls } = rig({ git: gitScript({ 'branch --show-current': { out: 'main\n' } }) });

    const out = await pulls.create(FORM);

    expect(out.outcome).toBe(BranchOutcome.Failed);
    expect(ghCalls.filter((call) => call.startsWith('pr create'))).toEqual([]);
  });

  it('answers with the open pull request instead of making a second one', async () => {
    const { pulls, ghCalls } = rig({ gh: ghScript({ 'pr list --repo acme/shop --head feat/hero --state open --json number,url,state,isDraft,statusCheckRollup --limit 1': { out: LISTED } }) });

    expect(await pulls.create(FORM)).toEqual({ outcome: BranchOutcome.Failed, text: `Pull request #7 is already open: ${PR_URL}`, url: PR_URL });
    expect(ghCalls.filter((call) => call.startsWith('pr create'))).toEqual([]);
  });

  it('refuses an unpushed branch unless asked to push', async () => {
    const { pulls, gitCalls } = rig({ git: gitScript({ 'rev-parse --verify --quiet refs/remotes/origin/feat/hero': { code: 1 } }) });

    expect(await pulls.create(FORM)).toEqual({ outcome: BranchOutcome.Failed, text: 'feat/hero is not on origin yet. Push it first, or choose Push and create.' });
    expect(gitCalls.filter((call) => call.startsWith('push'))).toEqual([]);
  });

  it('pushes with upstream and never forces, then creates', async () => {
    const { pulls, gitCalls } = rig({ git: gitScript({ 'rev-parse --verify --quiet refs/remotes/origin/feat/hero': { code: 1 } }) });

    const out = await pulls.create({ ...FORM, push: PullPush.Push });

    expect(out.outcome).toBe(BranchOutcome.Done);
    expect(gitCalls.filter((call) => call.startsWith('push'))).toEqual(['push -u origin feat/hero']);
    expect(gitCalls.filter((call) => /--force|--force-with-lease|\s-f\b|\+/.test(call))).toEqual([]);
  });

  it('stops and says why when the push is rejected', async () => {
    const { pulls, ghCalls } = rig({ git: gitScript({ 'rev-parse --verify --quiet refs/remotes/origin/feat/hero': { code: 1 }, 'push -u origin feat/hero': { code: 1, err: 'fatal: Authentication failed' } }) });

    expect(await pulls.create({ ...FORM, push: PullPush.Push })).toEqual({ outcome: BranchOutcome.Failed, text: 'Authentication failed' });
    expect(ghCalls.filter((call) => call.startsWith('pr create'))).toEqual([]);
  });

  it('asks for a title', async () => {
    expect(await rig().pulls.create({ ...FORM, title: '  ' })).toEqual({ outcome: BranchOutcome.Failed, text: 'Write a title for the pull request.' });
  });

  it('refuses a base that origin does not have', async () => {
    const { pulls } = rig({ git: gitScript({ 'rev-parse --verify --quiet refs/remotes/origin/ghost': { code: 1 } }) });

    expect(await pulls.create({ ...FORM, base: 'ghost' })).toEqual({ outcome: BranchOutcome.Failed, text: 'origin has no branch ghost.' });
  });

  it('creates with a dirty tree and says the uncommitted changes are not included', async () => {
    const { pulls } = rig({ git: gitScript({ 'status --porcelain=v2 --branch --untracked-files=all': { out: DIRTY } }) });

    const out = await pulls.create(FORM);

    expect(out.outcome).toBe(BranchOutcome.Done);
    expect(out.text).toContain('Your 1 uncommitted change is not in the pull request.');
  });

  it('uses the default base when none is given', async () => {
    const { pulls, ghCalls } = rig();

    await pulls.create({ ...FORM, base: '' });

    expect(ghCalls.at(-1)).toContain('--base main');
  });
});
