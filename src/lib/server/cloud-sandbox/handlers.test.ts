import { beforeEach, describe, expect, it, vi } from 'vitest';

const CREATED_LONG_AGO = '2026-01-01T00:00:00Z';

const mocks = vi.hoisted(() => ({ db: null as unknown, deps: null as unknown, user: null as unknown, plan: 'team_paid', trialCredits: 0, tier: null as unknown, env: {} as Record<string, string>, onPlan: null as null | (() => Promise<void>) }));

vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));

vi.mock('$lib/server/cli-auth', () => ({
  openOrg: async () => ({ call: { supabase: mocks.db, user: mocks.user, orgId: 'org-1' } })
}));

vi.mock('$lib/server/cloud/plan', async (importActual) => ({
  ...(await importActual<typeof import('$lib/server/cloud/plan')>()),
  planOf: async () => {
    if (mocks.onPlan) {
      await mocks.onPlan();
    }

    return { state: mocks.plan, editors: 1, seats: 0 };
  }
}));

vi.mock('$lib/server/ai-credits/trial-state', async (importActual) => ({
  ...(await importActual<typeof import('$lib/server/ai-credits/trial-state')>()),
  trialModeFor: async () => (mocks.trialCredits > 0 ? 'on' : 'off')
}));

vi.mock('$lib/server/cloud/bought-tier', () => ({ boughtTierOf: async () => mocks.tier }));

vi.mock('./deps', () => ({ sandboxDeps: () => mocks.deps }));


import { can, ORG_ROLES, OrgAction } from '$lib/org-roles';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { fakeProvider } from './testing/fake-provider';
import { createHash } from 'node:crypto';
import { QUIET_MS, TICK_MS, autosaveTick, emptySaved, freshAutosave, memorySaved } from './autosave';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';
import { COPY_TTL_MS, memoryCopies } from './copy';
import { appsHandler, askedHandler, copyHandler, leaveHandler, saveHandler, activityHandler, appHandler, openHandler, statusHandler, stayHandler, stopHandler } from './handlers';
import { nameOf, type Deps } from './service';
import { SandboxState } from './states';
import { Visibility, WipPlace } from './visibility';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const OTHER = '44444444-4444-4444-8444-444444444444';
const THIRD = '55555555-5555-4555-8555-555555555555';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };

const call = { userId: 'ada', hub: { token: async () => 'ghs_1', headOf: async () => 'abc123def456' } } as never;
const noHub = { userId: 'ada', hub: null } as never;

function world(role = 'developer', env: Record<string, string | undefined> = READY_ENV) {
  const provider = fakeProvider(NOW);
  const supabase = fakeDb(
    { team_projects: [
      { id: PROJECT, org_id: ORG, name: 'shop', repo: 'acme/shop' },
      { id: OTHER, org_id: ORG, name: 'blog', repo: 'acme/blog' },
      { id: THIRD, org_id: ORG, name: 'docs', repo: 'acme/docs' }
    ], orgs_members: [{ org_id: ORG, user_id: 'ada', role }] },
    { unique: UNIQUE }
  );
  const store = sandboxStore(supabase);
  const deps: Deps = {
    provider,
    store,
    env,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: { hosting: async () => null, visitors: async () => 0, session: async () => null, start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 3_600_000, ended: false }), touch: async () => undefined, close: async () => undefined, hostToken: async () => 'host' }
  };
  mocks.db = supabase;
  mocks.deps = deps;

  return { provider, store, deps };
}

beforeEach(() => {
  mocks.deps = null;
  mocks.onPlan = null;
  mocks.user = { id: 'ada', email_confirmed_at: CREATED_LONG_AGO, created_at: CREATED_LONG_AGO };
  mocks.plan = 'team_paid';
  mocks.trialCredits = 0;
  delete mocks.env.FEEGA_AI_ENABLED;
});

describe('the free hours of a Pro team', () => {
  it('are granted by the server, not by the person who opens', async () => {
    const granted: string[] = [];
    Object.assign(mocks.env, { FEEGA_AI_ENABLED: 'on', AI_GATEWAY_API_KEY: 'k' });
    const { deps } = world();
    deps.proTry = async (orgId) => void granted.push(orgId);

    expect((await openHandler(call, { project: PROJECT })).status).toBe(200);
    expect(granted).toEqual([ORG]);
  });
});

describe('a gift of free hours that fails', () => {
  it('never stops Cloud from opening', async () => {
    Object.assign(mocks.env, { FEEGA_AI_ENABLED: 'on', AI_GATEWAY_API_KEY: 'k' });
    const { deps } = world();
    deps.proTry = async () => {
      throw new Error('ledger down');
    };

    expect((await openHandler(call, { project: PROJECT })).status).toBe(200);
  });
});

describe('reopening after the machine was killed', () => {
  it('starts from the commit of the last autosave and keeps the edit that was saved', async () => {
    const { deps, provider } = world();
    const box = fakeBox({ 'a.txt': 'one' });
    const gh = fakeGithub();
    const store = memorySaved();
    deps.saved = store;
    const project = { id: PROJECT, orgId: ORG, repo: 'acme/shop', baseSha: 'base0', name: 'shop' };
    const context = (nowMs: number) => ({ run: box.run, gh: { ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: createHash('sha1').update('one').digest('hex') }] }, store, busy: new Set<string>(), nowMs, project });
    await autosaveTick(context(NOW));
    box.edit('a.txt', 'the sentence that was not saved by hand');
    await autosaveTick(context(NOW + TICK_MS));
    await autosaveTick(context(NOW + TICK_MS + QUIET_MS));
    const savedSha = (await store.get(PROJECT))!.lastSha;

    await openHandler(call, { project: PROJECT });

    expect(JSON.stringify(provider.calls.find((entry) => entry.op === 'run')!.args)).toContain(`tarball/${savedSha}`);
    expect([...gh.blobs.values()]).toContain(Buffer.from('the sentence that was not saved by hand').toString('base64'));
  });
});

describe('the status the page reads about saving', () => {
  it('carries the saved summary once the machine is running', async () => {
    const { deps, provider } = world();
    const store = memorySaved();
    deps.saved = store;
    await openHandler(call, { project: PROJECT });
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusHandler(call, { project: PROJECT });
    await store.put(PROJECT, { orgId: ORG, baseSha: 'b', autosave: { ...freshAutosave('tree', NOW), failures: 3 }, ref: 'r', lastSha: 'c0de0001', held: [], lastError: 'no-write', visible: { branch: 'feega/x', sha: 'c0de0002', pullUrl: null }, copy: { path: 'p', expiresAtMs: NOW + 1000 } });

    const body = await (await statusHandler(call, { project: PROJECT })).json();

    expect(body.saved).toMatchObject({ failures: 3, error: 'no-write', copyUntilMs: NOW + 1000, linkUrl: 'https://github.com/acme/shop/tree/feega/x' });
  });

  it('points Allow access at the installation page of the App', async () => {
    const { deps, provider } = world();
    const store = memorySaved();
    deps.saved = store;
    deps.installUrl = async () => 'https://github.com/settings/installations/42';
    await openHandler(call, { project: PROJECT });
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusHandler(call, { project: PROJECT });
    await store.put(PROJECT, { orgId: ORG, baseSha: 'b', autosave: freshAutosave(null, NOW), ref: '', lastSha: null, held: [], lastError: 'no-write' });

    expect((await (await statusHandler(call, { project: PROJECT })).json()).saved).toMatchObject({ allowUrl: 'https://github.com/settings/installations/42', hasCopy: false });
  });

  it('carries the bar the editor draws, with the button for an editor of the org', async () => {
    const { deps, provider } = world();
    const store = memorySaved();
    deps.saved = store;
    await openHandler(call, { project: PROJECT });
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusHandler(call, { project: PROJECT });
    await store.put(PROJECT, { orgId: ORG, baseSha: 'b', autosave: freshAutosave(null, NOW), ref: '', lastSha: null, held: [], lastError: 'github-not-connected' });

    const body = await (await statusHandler(call, { project: PROJECT })).json();

    expect(body.bar).toMatchObject({ kind: 'bar', text: "GitHub isn't connected. Your work isn't saved outside this cloud project.", button: { label: 'Connect GitHub' } });
  });

  it('has no saved summary when saving is off', async () => {
    world();
    await openHandler(call, { project: PROJECT });

    expect((await (await statusHandler(call, { project: PROJECT })).json()).saved).toBeNull();
  });
});

describe('stopping when work would be lost', () => {
  it('says how many files, so the person can choose', async () => {
    const { deps, provider } = world();
    await openHandler(call, { project: PROJECT });
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusHandler(call, { project: PROJECT });
    provider.run = async () => ({ exitCode: 0, stderr: '', stdout: '2' });
    deps.saveOut = async () => false;

    const response = await stopHandler(call, { project: PROJECT });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ ok: false, error: 'unsaved_changes', files: 2, message: 'Stopping now loses 2 files changed since the last save.' });
  });
});

describe('downloading the private copy', () => {
  async function withCopy(expiresAtMs: number) {
    const w = world();
    const store = memorySaved();
    const copies = memoryCopies();
    await copies.put('org-1/p/1.tgz', new Uint8Array([1]));
    w.deps.saved = store;
    w.deps.copies = copies;
    await store.put(PROJECT, { orgId: ORG, baseSha: 'b', autosave: freshAutosave(null, NOW), ref: '', lastSha: null, held: [], lastError: null, copy: { path: 'org-1/p/1.tgz', expiresAtMs } });

    return { ...w, store };
  }

  it('gives a link to the org editors and records the download', async () => {
    const { store } = await withCopy(NOW + 1000);

    const response = await copyHandler(call, { project: PROJECT });

    expect(await response.json()).toEqual({ ok: true, url: 'https://memory.invalid/org-1/p/1.tgz' });
    expect((await store.get(PROJECT))?.copy?.downloadedAtMs).toBe(NOW);
  });

  it('says there is no copy when none is kept', async () => {
    world().deps.saved = memorySaved();

    expect((await copyHandler(call, { project: PROJECT })).status).toBe(404);
  });

  it('keeps serving a copy past 14 days while it still exists', async () => {
    await withCopy(NOW - 1000);

    expect((await copyHandler(call, { project: PROJECT })).status).toBe(200);
  });
});

describe('the editor save and pull request buttons', () => {
  async function running() {
    const world_ = world();
    await openHandler(call, { project: PROJECT });
    const row = (await world_.store.byProject(PROJECT))!;
    const box = fakeBox({ 'a.txt': 'one' });
    const gh = fakeGithub();
    world_.deps.saved = memorySaved();
    world_.deps.github = async () => ({ ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: createHash('sha1').update('one').digest('hex') }] });
    world_.provider.run = async (_name, command) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args!.join(' ')) });
    await world_.store.move(row.id, [row.state], SandboxState.Running, { baseSha: 'abc123' });
    box.edit('a.txt', 'two');

    return { ...world_, gh, box };
  }

  it('saves to a feega branch and answers with where it is', async () => {
    await running();
    const answer = await saveHandler(call, { project: PROJECT });
    const body = await answer.json();

    expect(answer.status).toBe(200);
    expect(body).toMatchObject({ ok: true, branch: expect.stringMatching(/^feega\/shop-/), branchUrl: expect.stringContaining('https://github.com/acme/shop/tree/feega/shop-'), pullUrl: null });
  });

  it('pushes nothing on a retry of a public repository: the work goes to the private copy', async () => {
    const { gh, deps } = await running();
    const github = deps.github!;
    deps.github = async (orgId) => ({ ...(await github(orgId))!, visibility: async () => Visibility.Public });
    deps.copies = memoryCopies();

    expect(await (await saveHandler(call, { project: PROJECT, retry: true })).json()).toEqual({ ok: true });

    expect([...gh.refs.keys()]).toEqual([]);
    expect((await deps.saved!.get(PROJECT))!.copy).toBeTruthy();
  });

  it('opens a pull request when asked', async () => {
    const { gh } = await running();
    const body = await (await saveHandler(call, { project: PROJECT, pull: true })).json();

    expect(body.pullUrl).toBe('https://github.com/acme/site/pull/1');
    expect(gh.pulls).toHaveLength(1);
  });

  it('says plainly why it could not save, with the status of a conflict', async () => {
    const { deps } = await running();
    deps.github = async () => null;
    const answer = await saveHandler(call, { project: PROJECT });

    expect(answer.status).toBe(409);
    expect(await answer.json()).toMatchObject({ ok: false, error: 'no-write', message: expect.stringContaining('GitHub isn\'t connected') });
  });

  it('is refused for a viewer', async () => {
    await running();
    (mocks.db as { tables: Record<string, Record<string, unknown>[]> }).tables.orgs_members[0].role = 'viewer';

    expect((await saveHandler(call, { project: PROJECT })).status).toBe(403);
  });
});

describe('opening past the per-user limit', () => {
  it('names the project it paused to open this one', async () => {
    world();
    await openHandler(call, { project: PROJECT });
    await openHandler(call, { project: OTHER });

    expect(await (await openHandler(call, { project: THIRD })).json()).toEqual({ outcome: 'started', sid: 'sid1', state: 'installing', paused: { id: PROJECT, name: 'shop' } });
  });

  it('names the project that blocks it when someone is inside', async () => {
    const { deps } = world();
    await openHandler(call, { project: PROJECT });
    await openHandler(call, { project: OTHER });
    deps.shares.visitors = async () => 1;

    expect(await (await openHandler(call, { project: THIRD })).json()).toMatchObject({ outcome: 'refused', why: 'limit_concurrent', retryAtMs: null, rival: { id: PROJECT, name: 'shop' }, limit: { limit: 'machines', offer: { hoursPerDay: 18, machines: 3 } } });
  });
});

describe('the open handler', () => {
  it('opens a sandbox for a member, with the repo and the head commit from GitHub', async () => {
    const { provider } = world();

    const response = await openHandler(call, { project: PROJECT });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: 'started', sid: 'sid1', state: 'installing' });
    expect(provider.calls.find((one) => one.op === 'run')).toBeDefined();
    expect(JSON.stringify(provider.calls.find((one) => one.op === 'create')!.args)).toContain('Bearer ghs_1');
  });

  it('takes the org from the project row, never from the request', async () => {
    const { provider } = world();

    await openHandler(call, { project: PROJECT, orgId: 'someone-elses-org' });

    expect(provider.calls.find((one) => one.op === 'create')!.args).toMatchObject({ tags: { org: ORG } });
  });

  it('answers 404 for a project the caller cannot see, and 400 for a malformed id', async () => {
    world();
    (mocks.db as { tables: Record<string, unknown[]> }).tables.team_projects = [];

    expect((await openHandler(call, { project: PROJECT })).status).toBe(404);
    expect((await openHandler(call, { project: 'nope' })).status).toBe(400);
  });

  it('refuses a viewer, who cannot edit', async () => {
    const { provider } = world('viewer');

    expect((await openHandler(call, { project: PROJECT })).status).toBe(403);
    expect(provider.calls).toEqual([]);
  });

  it('answers 503 when the sandbox is not configured on the server', async () => {
    world();
    mocks.deps = null;

    expect((await openHandler(call, { project: PROJECT })).status).toBe(503);
  });

  it('shows a refusal as data, so the client can say why', async () => {
    world('developer', { ...READY_ENV, SANDBOX_ORG_IDS: '' });

    expect(await (await openHandler(call, { project: PROJECT })).json()).toEqual({ outcome: 'refused', why: 'not_allowed' });
  });

  it('refuses an account whose email is not confirmed, with no provider call', async () => {
    const { provider } = world();
    mocks.user = { id: 'ada', email_confirmed_at: null, created_at: CREATED_LONG_AGO };

    expect(await (await openHandler(call, { project: PROJECT })).json()).toEqual({ outcome: 'refused', why: 'email_unconfirmed', retryAtMs: null });
    expect(provider.calls).toEqual([]);
  });

  it.each(['solo_free', 'team_unpaid'])('refuses an org on the %s plan with needs_plan and no provider call', async (plan) => {
    const { provider } = world();
    mocks.plan = plan;

    expect(await (await openHandler(call, { project: PROJECT })).json()).toEqual({ outcome: 'refused', why: 'needs_plan', retryAtMs: null });
    expect(provider.calls).toEqual([]);
  });

  it('opens one machine for a team on the store trial, and a second one pauses the first', async () => {
    const { provider } = world();
    mocks.plan = 'solo_free';
    mocks.trialCredits = 100;

    expect((await (await openHandler(call, { project: PROJECT })).json()).outcome).not.toBe('refused');
    expect(await (await openHandler(call, { project: OTHER })).json()).toMatchObject({ outcome: 'started', paused: { id: PROJECT, name: 'shop' } });
    expect(provider.calls.length).toBeGreaterThan(0);
  });

  it('needs GitHub connected to read the repo', async () => {
    world();

    expect((await openHandler(noHub, { project: PROJECT })).status).toBe(401);
  });
});

describe('the status, activity, stay and stop handlers', () => {
  async function open() {
    const w = world();
    await openHandler(call, { project: PROJECT });
    w.provider.setStage(nameOf(ORG, PROJECT), 'ready');

    return w;
  }

  it('reports the state of the project sandbox', async () => {
    await open();

    expect(await (await statusHandler(call, { project: PROJECT })).json()).toMatchObject({ state: 'running', sid: 'sid1' });
  });

  it('tells the page why the boot failed', async () => {
    const w = world();
    await openHandler(call, { project: PROJECT });
    w.provider.setStage(nameOf(ORG, PROJECT), 'failed:share:feega: share failed: The app does not answer.');
    await statusHandler(call, { project: PROJECT });

    expect(await (await statusHandler(call, { project: PROJECT })).json()).toMatchObject({ state: 'failed', failedStage: 'share', failedReason: 'feega: share failed: The app does not answer.' });
  });

  it('extends the lease for a member who is active', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });
    (mocks.deps as Deps).nowMs = () => NOW + 2 * 60_000;

    const response = await activityHandler(call, { project: PROJECT });

    expect(await response.json()).toEqual({ extended: true });
    expect(provider.calls.filter((one) => one.op === 'extend')).toHaveLength(1);
  });

  it('never lets a viewer extend the lease', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });
    (mocks.db as { tables: Record<string, Record<string, unknown>[]> }).tables.orgs_members[0].role = 'viewer';
    provider.calls.length = 0;

    expect((await activityHandler(call, { project: PROJECT })).status).toBe(403);
    expect(provider.calls).toEqual([]);
  });

  it('refuses a stay unless the sandbox is running', async () => {
    await open();

    expect((await stayHandler(call, { project: PROJECT })).status).toBe(409);

    await statusHandler(call, { project: PROJECT });

    expect((await stayHandler(call, { project: PROJECT })).status).toBe(200);
  });

  it('saves on leave only for a running sandbox, and only for someone who can edit', async () => {
    await open();

    expect((await leaveHandler(call, { project: PROJECT })).status).toBe(409);

    await statusHandler(call, { project: PROJECT });

    expect(await (await leaveHandler(call, { project: PROJECT })).json()).toEqual({ ok: true, saved: null });
  });

  it('refuses a leave from a viewer', async () => {
    world('viewer');

    expect((await leaveHandler(call, { project: PROJECT })).status).toBe(403);
  });

  it('answers 502, not ok, when the provider will not stop the sandbox', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });
    provider.stop = async () => undefined;

    const response = await stopHandler(call, { project: PROJECT });

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ ok: false, error: 'stop_unverified' });
  });

  it('stops a running sandbox on request', async () => {
    const { provider } = await open();
    await statusHandler(call, { project: PROJECT });

    const response = await stopHandler(call, { project: PROJECT });

    expect(response.status).toBe(200);
    expect(provider.boxes.get(nameOf(ORG, PROJECT))!.state).toBe('stopped');
  });
});

describe('the app handler', () => {
  async function running() {
    const w = world();
    await openHandler(call, { project: PROJECT });
    w.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusHandler(call, { project: PROJECT });
    w.deps.shares.session = async (sid) => ({ sid, url: `https://oh.feega.app/s/${sid}`, expiresAtMs: NOW + 3_600_000, ended: false });
    w.provider.calls.length = 0;

    return w;
  }

  it('restarts the host of the running sandbox on the chosen app', async () => {
    const { provider } = await running();

    const response = await appHandler(call, { project: PROJECT, app: 'apps/web' });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: 'restarted' });
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).toContain('export FEEGA_APP=apps/web');
  });

  it('restarts on the repository root when the choice is the root, which a monorepo with an app at its root lists', async () => {
    const { provider } = await running();

    expect((await appHandler(call, { project: PROJECT, app: '.' })).status).toBe(200);
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).toContain('unset FEEGA_APP');
  });

  it('restarts the host on the app it already has when none is named, which is what new keys need', async () => {
    const { provider } = await running();

    expect((await appHandler(call, { project: PROJECT })).status).toBe(200);
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).toContain('/vercel/.feega-app');
  });

  it('refuses a folder that is not plain, with no provider call', async () => {
    const { provider } = await running();

    for (const app of ['../etc', 'a b', '', 7]) {
      expect((await appHandler(call, { project: PROJECT, app })).status).toBe(400);
    }
    expect(provider.calls).toEqual([]);
  });

  it('answers 409 when the sandbox is not running', async () => {
    world();

    expect((await appHandler(call, { project: PROJECT, app: 'apps/web' })).status).toBe(409);
  });

  it('refuses a viewer', async () => {
    world('viewer');

    expect((await appHandler(call, { project: PROJECT, app: 'apps/web' })).status).toBe(403);
  });
});

describe('opening a sandbox per role, as the table says', () => {
  for (const role of ORG_ROLES) {
    it(`${role} ${can(role, OrgAction.Edit) ? 'opens' : 'is refused'}`, async () => {
      world(role);

      const response = await openHandler(call, { project: PROJECT });

      expect(response.status === 403).toBe(!can(role, OrgAction.Edit));
    });
  }
});

describe('telling the person at open that Feega cannot save here', () => {
  const installation = (owner: string) => ({ id: 1, owner, url: `https://github.com/settings/installations/${owner}`, contentsWrite: true, selection: 'all' as const, suspended: false });

  const callOf = (owners: string[]) => ({ userId: 'ada', hub: { token: async () => 'ghs_1', headOf: async () => 'abc123def456', writeInstallations: async () => owners.map(installation), installationRepos: async () => [] } }) as never;

  async function opened(owners: string[]) {
    const { deps, provider } = world();
    const store = memorySaved();
    deps.saved = store;
    deps.installUrl = async () => 'https://github.com/apps/feega/installations/new?suggested_target_id=7';
    await openHandler(callOf(owners), { project: PROJECT });
    provider.setStage(nameOf(ORG, PROJECT), 'ready');

    return { deps, provider, store };
  }

  it('says it before any work: no installation covers the owner of the repository', async () => {
    await opened(['andreabuttarelli']);

    const body = await (await statusHandler(callOf(['andreabuttarelli']), { project: PROJECT })).json();

    expect(body.saved).toMatchObject({ error: 'no-write', allowUrl: 'https://github.com/apps/feega/installations/new?suggested_target_id=7', owner: 'acme' });
    expect(body.bar).toMatchObject({ kind: 'bar', text: "GitHub won't let Feega save this project yet. Your work is only in this cloud project.", button: { label: 'Allow it on GitHub' } });
  });

  it('says nothing when the owner is covered', async () => {
    const { store } = await opened(['acme']);

    expect((await store.get(PROJECT))?.lastError ?? null).toBeNull();
  });

  it('says saved with Feega, and why on hover, when a public repo keeps its work in the private copy', async () => {
    const { store } = await opened(['acme']);
    await store.put(PROJECT, { ...emptySaved(ORG, 'abc123def456', NOW), autosave: freshAutosave('tree', NOW), wip: WipPlace.PrivateCopy });

    const body = await (await statusHandler(callOf(['acme']), { project: PROJECT })).json();

    expect(body.bar).toMatchObject({ kind: 'saved', text: 'Saved with Feega, just now', title: 'Saved with Feega. This repo is public, so it goes to GitHub only when you say so.' });
  });

  it('shows waiting for the owner after the person pressed the button', async () => {
    await opened(['andreabuttarelli']);

    await askedHandler(callOf(['andreabuttarelli']), { project: PROJECT });
    const body = await (await statusHandler(callOf(['andreabuttarelli']), { project: PROJECT })).json();

    expect(body.bar.text).toBe('Waiting for acme to approve Feega on GitHub. Your work is only in this cloud project.');
  });

  it('checks again by itself when the person comes back, shows saved, and saves the work to GitHub', async () => {
    const { deps, store } = await opened(['andreabuttarelli']);
    await statusHandler(callOf(['andreabuttarelli']), { project: PROJECT });
    const box = fakeBox({ 'a.txt': 'one' });
    const gh = fakeGithub();
    deps.github = async () => ({ ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: createHash('sha1').update('one').digest('hex') }] });
    deps.provider.run = async (_name, command) => ({ exitCode: 0, stderr: '', stdout: await box.run((command.args ?? []).join(' ')) });
    await statusHandler(callOf(['andreabuttarelli']), { project: PROJECT });
    expect((await store.get(PROJECT))?.lastError).toBe('no-write');
    box.edit('board.json', '{"cards":1}');

    const body = await (await statusHandler(callOf(['andreabuttarelli', 'acme']), { project: PROJECT })).json();

    expect(body.saved.error).toBeNull();
    expect(gh.moves).toHaveLength(1);
  });
});

describe('reopening when the only copy of the work is the private one', () => {
  const COPY_PATH = `${ORG}/${PROJECT}/1.tgz`;

  async function rebuilt(saved: Partial<ReturnType<typeof emptySaved>>) {
    const w = world();
    const store = memorySaved();
    const copies = memoryCopies();
    await copies.put(COPY_PATH, new Uint8Array([1]));
    w.deps.saved = store;
    w.deps.copies = copies;
    await store.put(PROJECT, { ...emptySaved(ORG, 'abc123def456', NOW - 3_600_000), lastError: 'no-write', copy: { path: COPY_PATH, expiresAtMs: NOW - 60_000 + COPY_TTL_MS }, ...saved });
    await openHandler(call, { project: PROJECT });
    const script = JSON.stringify(w.provider.calls.find((entry) => entry.op === 'run')!.args);

    return { ...w, store, script };
  }

  it('applies the copy on the rebuilt machine, and says it is safe for now, not for days', async () => {
    const { script, store } = await rebuilt({});

    expect(script).toContain(`https://memory.invalid/${COPY_PATH}`);
    expect((await store.get(PROJECT))?.autosave.savedTree).toBeNull();
    expect((await store.get(PROJECT))?.copy?.path).toBe(COPY_PATH);
  });

  it('fetches the older base too when GitHub has a newer commit, to tell what each side changed', async () => {
    const { script } = await rebuilt({ baseSha: '0ddba5e00000' });

    expect(script).toContain('tarball/0ddba5e00000');
    expect(script).toContain('tarball/abc123def456');
  });

  it('does not touch the copy when a later autosave on GitHub is newer', async () => {
    const { script } = await rebuilt({ lastSha: 'abc123def456', ref: 'refs/feega/autosave/x', autosave: { ...freshAutosave(null, NOW), savedAtMs: NOW } });

    expect(script).not.toContain('memory.invalid');
  });
});

describe('the apps of a project', () => {
  const kit = JSON.stringify({ name: 'web', scripts: { dev: 'vite dev' }, devDependencies: { '@sveltejs/kit': '2' } });
  const next = JSON.stringify({ name: 'landing', scripts: { dev: 'next dev' }, dependencies: { next: '15' } });
  const files: Record<string, string> = { 'web/package.json': kit, 'landing/package.json': next };
  const hubOf = (listed: Record<string, string> | Error) => ({ userId: 'ada', hub: { token: async () => 'ghs_1', headOf: async () => 'abc123def456', treeAt: async () => { if (listed instanceof Error) { throw listed; } return Object.keys(listed).map((path) => ({ path, sha: path, size: 1 })); }, blobText: async (_repo: string, sha: string) => (listed as Record<string, string>)[sha] } }) as never;

  it('lists them for a viewer, read from the repository and never touching a machine', async () => {
    const { provider } = world('viewer');

    const response = await appsHandler(hubOf(files), { project: PROJECT });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ apps: [{ app: 'landing', name: 'landing', framework: 'Next.js' }, { app: 'web', name: 'web', framework: 'SvelteKit' }] });
    expect(provider.calls).toEqual([]);
  });

  it('answers an empty list when GitHub fails or is not connected, so opening never waits on it', async () => {
    world();

    expect(await (await appsHandler(hubOf(new Error('down')), { project: PROJECT })).json()).toEqual({ apps: [] });
    expect(await (await appsHandler(noHub, { project: PROJECT })).json()).toEqual({ apps: [] });
  });

  it('answers 404 for a project the caller cannot see', async () => {
    world();
    (mocks.db as { tables: Record<string, unknown[]> }).tables.team_projects = [];

    expect((await appsHandler(hubOf(files), { project: PROJECT })).status).toBe(404);
  });
});

describe('opening on a chosen app', () => {
  async function running() {
    const w = world();
    await openHandler(call, { project: PROJECT });
    w.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusHandler(call, { project: PROJECT });
    w.deps.shares.session = async (sid) => ({ sid, url: `https://oh.feega.app/s/${sid}`, expiresAtMs: NOW + 3_600_000, ended: false });
    let next = 1;
    w.deps.shares.start = async () => ({ sid: `sid${++next}`, url: 'https://oh.feega.app/s', expiresAtMs: NOW + 3_600_000, ended: false });
    w.provider.calls.length = 0;

    return w;
  }

  it('starts the machine on the chosen app', async () => {
    const { provider } = world();

    expect((await openHandler(call, { project: PROJECT, app: 'apps/web' })).status).toBe(200);
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).toContain('echo apps/web > /vercel/.feega-app');
  });

  it('refuses a folder that is not plain, with no machine started', async () => {
    const { provider } = world();

    for (const app of ['../etc', 'a b', '', 7]) {
      expect((await openHandler(call, { project: PROJECT, app })).status).toBe(400);
    }
    expect(provider.calls).toEqual([]);
  });

  it('switches a running machine that serves another app and answers the new session', async () => {
    const { provider } = await running();
    provider.answer('cat /vercel/.feega-app', { exitCode: 0, stdout: 'set:landing', stderr: '' });

    const body = await (await openHandler(call, { project: PROJECT, app: 'web' })).json();

    expect(body).toMatchObject({ outcome: 'running', sid: 'sid2' });
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).toContain('export FEEGA_APP=web');
  });

  it('reports the machine as starting until the host joined the new session, so no one opens a bare one', async () => {
    const { provider, deps } = await running();
    provider.answer('cat /vercel/.feega-app', { exitCode: 0, stdout: 'set:landing', stderr: '' });
    const up = new Set<string>();
    deps.shares.hostUp = async (sid) => up.has(sid);
    await openHandler(call, { project: PROJECT, app: 'web' });

    expect(await (await statusHandler(call, { project: PROJECT })).json()).toMatchObject({ state: 'starting', sid: 'sid2' });
    up.add('sid2');
    expect(await (await statusHandler(call, { project: PROJECT })).json()).toMatchObject({ state: 'running', sid: 'sid2' });
  });

  it('joins a running machine that already serves the chosen app, with no restart', async () => {
    const { provider } = await running();
    provider.answer('cat /vercel/.feega-app', { exitCode: 0, stdout: 'set:web', stderr: '' });

    const body = await (await openHandler(call, { project: PROJECT, app: 'web' })).json();

    expect(body).toMatchObject({ outcome: 'running', sid: 'sid1' });
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).not.toContain('FEEGA_APP');
  });

  it('joins as before when no app is named', async () => {
    const { provider } = await running();

    expect(await (await openHandler(call, { project: PROJECT })).json()).toMatchObject({ outcome: 'running', sid: 'sid1' });
    expect(JSON.stringify(provider.calls.filter((one) => one.op === 'run'))).not.toContain('/vercel/.feega-app');
  });
});

describe('running independent open checks together', () => {
  it('starts the GitHub read before the plan read ends', async () => {
    world();
    let planFinished = false;
    let releasePlan!: () => void;
    const planGate = new Promise<void>((resolve) => {
      releasePlan = resolve;
    });
    mocks.onPlan = async () => {
      await planGate;
      planFinished = true;
    };
    let githubStartedBeforePlanFinished = false;
    const overlappingCall = {
      userId: 'ada',
      hub: {
        headOf: async () => 'abc123def456',
        token: async () => {
          githubStartedBeforePlanFinished = !planFinished;
          releasePlan();

          return 'ghs_1';
        }
      }
    } as never;

    const response = await openHandler(overlappingCall, { project: PROJECT });

    expect(response.status).toBe(200);
    expect(githubStartedBeforePlanFinished).toBe(true);
  });

  it('still throws the same error when the GitHub read fails', async () => {
    world();
    const failingCall = {
      userId: 'ada',
      hub: {
        headOf: async () => 'abc123def456',
        token: async () => {
          throw new Error('github down');
        }
      }
    } as never;

    await expect(openHandler(failingCall, { project: PROJECT })).rejects.toThrow('github down');
  });
});
