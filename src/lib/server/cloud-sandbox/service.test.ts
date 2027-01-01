import { describe, expect, it, vi } from 'vitest';
import { carryRefOf } from '../../../../packages/carry-on/src/ref';
import { gzipSync } from 'node:zlib';
import { carryCopyPath } from '../../../../packages/carry-on/src/copy-path';
import { memoryCopies } from './copy';
import { gitGithub } from './testing/git-github';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { BOOT_STALL_MS, CREDITS_GRACE_MS, IDLE_WINDOW_MS, SANDBOX_TIMEOUT_MS, STOP_ATTEMPTS, STUCK_MS, WARNING_LEAD_MS } from './limits';
import { sandboxStore } from './ledger-db';
import { Denial } from './abuse';
import { NoRoom, ProviderKind, RunState } from './provider';
import { Outcome, Readiness, Refusal, StopCause, StopResult, Switched, activity, nameOf, openSandbox, statusOf, stopSandbox, switchApp, type Deps, type OpenInput } from './service';
import { SandboxState } from './states';
import { CREDENTIAL_BODY_ENV } from './bootstrap';
import { CREDENTIAL_FILE } from './credential-delivery';
import type { Command } from './provider';
import { Standing } from '../spend/global-cap';
import { AlertKind } from '../spend/owner-alert';
import { fakeProvider } from './testing/fake-provider';
import { freshAutosave, memorySaved } from './autosave';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const MINUTE = 60_000;

const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };

const savedWith = async ({ baseSha, lastSha }: { baseSha: string; lastSha: string | null }) => {
  const saved = memorySaved();
  await saved.put(PROJECT, { orgId: ORG, baseSha, autosave: freshAutosave('tree', 0), ref: 'refs/feega/autosave/shop', lastSha, held: [], lastError: null });

  return saved;
};

const input = (over: Partial<OpenInput> = {}): OpenInput => ({ userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: 'ghs_1', account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE, ...over });

function setup(env: Record<string, string | undefined> = READY_ENV) {
  const provider = fakeProvider(NOW);
  const db = fakeDb({}, { unique: UNIQUE });
  const store = sandboxStore(db);
  const clock = { nowMs: NOW };
  const touched: string[] = [];
  const closed: string[] = [];
  const started: unknown[] = [];
  const ended = new Set<string>();
  const relayClosed = new Set<string>();
  const hostMissing = new Set<string>();
  const silent = new Set<string>();
  const expiry = { ms: NOW + 12 * 3_600_000 };
  let fresh: string | null = null;
  const deps: Deps = {
    provider,
    store,
    env,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      hosting: async (_project, _nowMs, except) => (fresh !== null && fresh !== except && !silent.has(fresh) ? fresh : null),
      visitors: async () => 0,
      session: async (sid) => (sid === 'sid1' ? { sid, url: 'https://sid1.feega.cloud', expiresAtMs: expiry.ms, ended: ended.has(sid) } : null),
      start: async (request) => (started.push(request), { sid: `sid${started.length}`, url: `https://sid${started.length}.feega.cloud`, expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      touch: async (sid) => void touched.push(sid),
      close: async (sid) => void closed.push(sid),
      closed: async (sid) => relayClosed.has(sid),
      hostUp: async (sid) => !hostMissing.has(sid),
      hostToken: async ({ sid, expMs }) => `host-${sid}-${expMs}`
    }
  };

  return { deps, provider, store, db, clock, touched, closed, started, ended, relayClosed, hostMissing, silent, expiry, setFresh: (sid: string | null) => (fresh = sid) };
}

const mutating = (calls: { op: string }[]) => calls.filter((call) => ['create', 'run', 'write', 'extend', 'retarget', 'stop', 'remove'].includes(call.op));

describe('opening a sandbox', () => {
  it('is refused, with no provider call, for an org that is not on the allow-list', async () => {
    const { deps, provider } = setup({ ...READY_ENV, SANDBOX_ORG_IDS: '' });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.NotAllowed });
    expect(provider.calls).toEqual([]);
  });

  it('is refused for a free team during the free Cloud period: sandboxes stay paid or invited', async () => {
    const { deps, provider } = setup({ ...READY_ENV, SANDBOX_ORG_IDS: '', FREE_CLOUD_UNTIL: '2099-01-01' });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.NotAllowed });
    expect(provider.calls).toEqual([]);
  });

  it('is refused while the kill switch is on', async () => {
    const { deps, provider } = setup({ ...READY_ENV, SANDBOX_KILL: '1' });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.Killed });
    expect(provider.calls).toEqual([]);
  });

  it('joins a session that already exists anywhere, and costs nothing', async () => {
    const { deps, provider, setFresh } = setup();
    setFresh('livesid');

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Joined, sid: 'livesid', state: null });
    expect(provider.calls).toEqual([]);
  });

  it('starts a machine when the share seen a moment ago has nobody answering behind it', async () => {
    const { deps, setFresh, silent } = setup();
    setFresh('left-behind');
    silent.add('left-behind');

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Started });
  });

  it('answers with the machine that is starting, not with a share that nobody can enter yet', async () => {
    const { deps, setFresh } = setup();
    await openSandbox(deps, input());
    setFresh('sid1');

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Busy, state: SandboxState.Installing });
  });

  it('creates from the base snapshot the deployment names, so the host and the tools are already installed', async () => {
    const { deps, provider } = setup();

    await openSandbox({ ...deps, baseSnapshotId: 'snap_base' }, input());

    expect(provider.calls.find((call) => call.op === 'create')!.args).toEqual(expect.objectContaining({ baseSnapshotId: 'snap_base' }));
  });

  it('starts the watcher that tells the server when the work settled', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input());

    const scripts = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
    expect(scripts.some((script) => script.includes('https://oh.feega.app/api/v1/cloud/sandbox/settled'))).toBe(true);
  });

  it('creates 2 vCPU, open egress with the GitHub token brokered, tagged with org and project', async () => {
    const { deps, provider } = setup();

    const opened = await openSandbox(deps, input());

    const create = provider.calls.find((call) => call.op === 'create')!;
    const spec = create.args as { name: string; tags: Record<string, string>; timeoutMs: number; networkPolicy: { allow: Record<string, unknown[]> } };
    expect(opened).toEqual({ outcome: Outcome.Started, sid: 'sid1', state: SandboxState.Installing });
    expect(spec.name).toBe(nameOf(ORG, PROJECT));
    expect(spec.tags).toEqual({ app: 'feega-sandbox', org: ORG, project: PROJECT });
    expect(spec.timeoutMs).toBe(SANDBOX_TIMEOUT_MS);
    expect(Object.keys(spec.networkPolicy.allow).sort()).toEqual(['*', 'api.github.com', 'codeload.github.com']);
    expect(JSON.stringify(spec.networkPolicy)).toContain('Bearer ghs_1');
    expect(JSON.stringify(spec.networkPolicy)).toContain('/repos/acme/shop/tarball/abc123');
  });

  it('starts the host detached with the host token of the share session, never the user token', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input());

    const run = provider.calls.find((call) => call.op === 'run')!.args as { env: Record<string, string>; detached: boolean; args: string[] };
    expect(run.detached).toBe(true);
    expect(provider.calls.find((call) => call.op === 'run')!.args).toMatchObject({ cmd: 'bash', args: ['-c', expect.any(String)] });
    expect(run.env.FEEGA_SHARE_SID).toBe('sid1');
    expect(run.env.FEEGA_SHARE_HOST_TOKEN).toMatch(/^host-sid1-/);
    expect(JSON.stringify(run)).not.toContain('ghs_1');
  });

  it('bounds the host token to four hours at most', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input());

    const run = provider.calls.find((call) => call.op === 'run')!.args as { env: Record<string, string> };
    const exp = Number(run.env.FEEGA_SHARE_HOST_TOKEN.split('-').at(-1));
    expect(exp).toBeLessThanOrEqual(NOW + 4 * 3_600_000);
  });

  it('starts again after a failed create, replacing the sandbox the failure left behind', async () => {
    const { deps, provider, store } = setup();
    await openSandbox(deps, input());
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [row.state], SandboxState.Failed, { failedStage: 'create' });

    const opened = await openSandbox(deps, input());

    expect(opened.outcome).toBe(Outcome.Started);
    expect(provider.boxes.get((await store.byProject(PROJECT))!.providerName)?.state).toBe(RunState.Running);
  });

  it('is idempotent: two opens at once create the sandbox once', async () => {
    const { deps, provider } = setup();

    const [a, b] = await Promise.all([openSandbox(deps, input()), openSandbox(deps, input({ userId: 'bo' }))]);

    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);
    expect([a.outcome, b.outcome].sort()).toEqual([Outcome.Busy, Outcome.Started]);
  });

  it('shows what exists instead of making another when the sandbox is already running', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(deps, { projectId: PROJECT });
    provider.calls.length = 0;

    const again = await openSandbox(deps, input());

    expect(again).toMatchObject({ outcome: Outcome.Running, sid: 'sid1' });
    expect(mutating(provider.calls)).toEqual([]);
  });

  it('is refused over the daily cap, with no provider call', async () => {
    const { deps, provider, store } = setup({ ...READY_ENV, SANDBOX_DAILY_CAP_USD: '0.01' });
    const row = (await store.insert({ orgId: ORG, projectId: 'other', providerName: 'fs-x', region: 'fra1', repo: 'a/b', shareSessionId: null, hostVersion: '1', createdBy: 'ada', baseSha: null }, NOW))!;
    await store.book({ providerSessionId: 's', sandboxId: row.id, orgId: ORG, projectId: 'other', startedAtMs: NOW - MINUTE, stoppedAtMs: NOW, stopReason: 'requested', durationMs: MINUTE, activeCpuMs: 0, ingressBytes: 0, egressBytes: 0, costMicros: 20_000, costIsWorstCase: false, reconciledAtMs: NOW });

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.CapDaily });
    expect(provider.calls).toEqual([]);
  });

  it('is refused with Cloud full when the global cap is reached, with no provider call', async () => {
    const { deps, provider } = setup();
    deps.spend = { read: async () => ({ caps: { dailyMicros: 1, monthlyMicros: 1 }, spend: { hourMicros: 0, dayMicros: 1, monthMicros: 1 }, standing: Standing.Full, paidDayMicros: 0 }) };

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.CloudFull });
    expect(provider.calls).toEqual([]);
  });

  it('gives the new machine its credential before the host starts', async () => {
    const { deps, provider } = setup();
    deps.credential = async (row) => ({ token: `fmc_${row.id}`, expiresAtMs: NOW + 1_200_000 });

    await openSandbox(deps, input());

    expect(provider.calls.some((call) => call.op === 'write' && call.args === CREDENTIAL_FILE)).toBe(false);
    const boot = provider.calls.find((call) => call.op === 'run')?.args as Command;
    expect(boot.env?.[CREDENTIAL_BODY_ENV]).toBeDefined();
    expect((boot.args ?? []).join(' ')).not.toContain('fmc_');
    expect((boot.args ?? []).join(' ')).toContain(CREDENTIAL_FILE);
    expect((boot.args ?? []).join(' ')).toContain(`unset ${CREDENTIAL_BODY_ENV}`);
  });

  it('writes no credential while credits are off', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input());

    expect(provider.calls.some((call) => call.op === 'write' && call.args === CREDENTIAL_FILE)).toBe(false);
    const boot = provider.calls.find((call) => call.op === 'run')?.args as Command;
    expect(boot.env?.[CREDENTIAL_BODY_ENV]).toBeUndefined();
  });

  it('tells the owner when a team cap refuses an open', async () => {
    const { deps, store } = setup({ ...READY_ENV, SANDBOX_DAILY_CAP_USD: '0.01' });
    const told: string[] = [];
    deps.ownerAlert = async (kind) => void told.push(kind);
    const row = (await store.insert({ orgId: ORG, projectId: 'other', providerName: 'fs-x', region: 'fra1', repo: 'a/b', shareSessionId: null, hostVersion: '1', createdBy: 'ada', baseSha: null }, NOW))!;
    await store.book({ providerSessionId: 's', sandboxId: row.id, orgId: ORG, projectId: 'other', startedAtMs: NOW - MINUTE, stoppedAtMs: NOW, stopReason: 'requested', durationMs: MINUTE, activeCpuMs: 0, ingressBytes: 0, egressBytes: 0, costMicros: 20_000, costIsWorstCase: false, reconciledAtMs: NOW });

    await openSandbox(deps, input());

    expect(told).toEqual([AlertKind.TeamCap]);
  });

  it('degrades to a refusal before the migration is applied', async () => {
    const { deps } = setup();
    deps.store = { ...deps.store, byProject: async () => { throw new (await import('./ledger-db')).NotReady(); } };

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.NotReady });
  });
});

describe('stopping a sandbox', () => {
  it('closes its share, so the host token dies with the sandbox', async () => {
    const { deps, store, closed } = setup();
    await openSandbox(deps, input());

    await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(closed).toEqual(['sid1']);
  });

  async function running() {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(world.deps, { projectId: PROJECT });

    return { ...world, name: nameOf(ORG, PROJECT) };
  }

  it('confirms with the provider that the sandbox is not running before it calls it stopped', async () => {
    const { deps, store, provider, name } = await running();

    const result = await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(result).toBe(StopResult.Stopped);
    expect(provider.calls.filter((call) => call.op === 'view' && call.name === name).length).toBeGreaterThan(0);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });

  it('tries again when the provider ignores the first stop', async () => {
    const { deps, store, provider, name } = await running();
    const stop = provider.stop;
    let ignored = 1;
    provider.stop = async (target) => (ignored-- > 0 ? void provider.calls.push({ op: 'stop', name: target }) : stop(target));

    const result = await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(result).toBe(StopResult.Stopped);
    expect(provider.calls.filter((call) => call.op === 'stop')).toHaveLength(2);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('marks the row failed to stop, and records it, when the provider never stops', async () => {
    const { deps, store, provider, name } = await running();
    provider.stop = async (target) => void provider.calls.push({ op: 'stop', name: target });

    const result = await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(result).toBe(StopResult.Unverified);
    expect(provider.calls.filter((call) => call.op === 'stop')).toHaveLength(STOP_ATTEMPTS);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Running);
    expect(await store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Failed, failedStage: 'stop_failed' });
    expect(await store.reconcilesSince(0)).toContainEqual(expect.objectContaining({ action: 'stop_unverified', providerName: name }));
  });

  it('finishes a stop that was parked and never completed', async () => {
    const { deps, store, provider, name } = await running();
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Running], SandboxState.Stopping);

    const result = await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(result).toBe(StopResult.Stopped);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });

  it('is idempotent: a second stop changes nothing and still answers stopped', async () => {
    const { deps, store } = await running();
    await stopSandbox(deps, (await store.byProject(PROJECT))!);

    const again = await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(again).toBe(StopResult.Stopped);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });

  it('stops a sandbox the row calls stopped but the provider still runs', async () => {
    const { deps, store, provider, name } = await running();
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Running], SandboxState.Stopped);

    const result = await stopSandbox(deps, (await store.byProject(PROJECT))!);

    expect(result).toBe(StopResult.Stopped);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('does not join a live share whose host went down with the sandbox', async () => {
    const { deps, store, setFresh } = await running();
    await stopSandbox(deps, (await store.byProject(PROJECT))!);
    setFresh('sid1');

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Started });
  });
});

describe('opening a stopped sandbox', () => {
  async function asleep() {
    const world = setup();
    await openSandbox(world.deps, input());
    const name = nameOf(ORG, PROJECT);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Installing], SandboxState.Stopped, { stoppedAtMs: NOW });
    world.provider.kill(name);
    world.provider.calls.length = 0;

    return world;
  }

  it('records the provider it was recreated on, so a later call goes to the new one', async () => {
    const { deps, store } = await asleep();
    expect((await store.byProject(PROJECT))?.provider).toBe(ProviderKind.Vercel);
    deps.kind = ProviderKind.Agent37;

    await openSandbox(deps, input());

    expect((await store.byProject(PROJECT))?.provider).toBe(ProviderKind.Agent37);
  });

  it('with an archive route, bootstraps through a ticket and sends no credential in the network policy', async () => {
    const { deps, provider } = await asleep();
    const issued: unknown[] = [];
    deps.archive = { url: 'https://oh.feega.app/api/v1/cloud/sandbox/tarball', issue: async (ask) => (issued.push(ask), 'tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx') };

    await openSandbox(deps, input({ githubToken: 'ghs_2' }));

    const created = provider.calls.find((call) => call.op === 'create')!;
    const script = JSON.stringify(provider.calls.find((call) => call.op === 'run')!.args);
    expect(JSON.stringify(created.args)).not.toContain('ghs_2');
    expect(script).toContain('Bearer tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx');
    expect(script).not.toContain('ghs_2');
    expect(issued).toEqual([{ orgId: ORG, repo: 'acme/shop', sha: 'abc123' }]);
  });

  it('reopens from the commit of the last save and keeps the original base for the diff', async () => {
    const { deps, provider, store } = await asleep();
    deps.saved = await savedWith({ baseSha: 'abc123', lastSha: 'def456' });

    await openSandbox(deps, input({ sha: 'abc123' }));

    expect(JSON.stringify(provider.calls.find((call) => call.op === 'run')!.args)).toContain('tarball/def456');
    expect(JSON.stringify(provider.calls.find((call) => call.op === 'run')!.args)).not.toContain('tarball/abc123');
    expect((await store.byProject(PROJECT))!.baseSha).toBe('abc123');
  });

  describe('work carried by a computer', () => {
    const PERSON = '3f2a9c10-aaaa-4bbb-8ccc-123456789abc';

    async function carried(flag: string | undefined) {
      const hub = gitGithub();
      const base = hub.push({ 'a.txt': 'a\n' });
      const blob = await hub.blob('acme/shop', Buffer.from('laptop\n').toString('base64'));
      const tree = await hub.tree('acme/shop', await hub.baseTree('acme/shop', base), [{ path: 'b.txt', mode: '100644', type: 'blob', sha: blob }]);
      await hub.moveRef('acme/shop', carryRefOf({ person: PERSON, place: 'laptop-0001' }), await hub.commit('acme/shop', { message: 'Feega carry-on', tree, parent: base }));
      const world = await asleep();
      world.deps.env = { ...world.deps.env, ...(flag && { CARRY_ON: flag }) };
      world.deps.github = async () => hub;
      world.deps.saved = memorySaved();
      await openSandbox(world.deps, input({ userId: PERSON, sha: base }));

      return { ...world, hub, base, fetched: JSON.stringify(world.provider.calls.find((call) => call.op === 'run')!.args) };
    }

    it('reopens from it when the flag is on, and keeps it on the autosave ref', async () => {
      const { deps, hub, base, fetched } = await carried('1');
      const row = (await deps.saved!.get(PROJECT))!;

      expect(row.lastSha).toBeTruthy();
      expect(fetched).toContain(`tarball/${row.lastSha}`);
      expect(hub.show(row.lastSha!, 'b.txt')?.toString()).toBe('laptop\n');
      expect(hub.show(row.lastSha!, 'a.txt')?.toString()).toBe('a\n');
      expect(hub.head(row.ref)).toBe(row.lastSha);
      expect(row.baseSha).toBe(base);
      hub.discard();
    });

    async function copied(flag: string | undefined, saved?: Awaited<ReturnType<typeof savedWith>>) {
      const copies = memoryCopies();
      const path = carryCopyPath({ orgId: ORG, projectId: PROJECT, ref: carryRefOf({ person: PERSON, place: 'laptop-0001' }) })!;
      await copies.put(path, gzipSync(JSON.stringify({ base: 'abc123', files: [{ path: 'b.txt', mode: '100644', base64: Buffer.from('laptop\n').toString('base64') }], deleted: [] })));
      const world = await asleep();
      world.deps.env = { ...world.deps.env, ...(flag && { CARRY_ON: flag }) };
      world.deps.copies = copies;
      world.deps.saved = saved ?? memorySaved();
      await openSandbox(world.deps, input({ userId: PERSON, sha: 'abc123' }));

      return { ...world, path, script: JSON.stringify(world.provider.calls.find((call) => call.op === 'run')!.args) };
    }

    it('reopens from the copy of a computer for a public repository, and restores it on the machine', async () => {
      const { script, path, deps } = await copied('1');

      expect(script).toContain(`https://memory.invalid/${path}`);
      expect((await deps.saved!.get(PROJECT))).toMatchObject({ baseSha: 'abc123' });
    });

    it('does not look at the copy of a computer while the flag is off', async () => {
      const { script, path } = await copied(undefined);

      expect(script).not.toContain(path);
    });

    it('leaves the copy of a computer alone when Cloud has work of its own', async () => {
      const own = await savedWith({ baseSha: 'abc123', lastSha: null });
      const row = (await own.get(PROJECT))!;
      await own.put(PROJECT, { ...row, copy: { path: 'org/own.json.gz', expiresAtMs: NOW + 1000 } });

      const { script, path } = await copied('1', own);

      expect(script).not.toContain(path);
    });

    it('does not look at it while the flag is off', async () => {
      const { deps, hub, base, fetched } = await carried(undefined);

      expect(fetched).toContain(`tarball/${base}`);
      expect((await deps.saved!.get(PROJECT))?.lastSha ?? null).toBeNull();
      hub.discard();
    });
  });

  it('reopens from the newest commit when Cloud saved no change, whatever base a first tick stored', async () => {
    const { deps, provider, store } = await asleep();
    deps.saved = await savedWith({ baseSha: 'abc123', lastSha: null });

    await openSandbox(deps, input({ sha: 'fff999' }));

    expect(JSON.stringify(provider.calls.find((call) => call.op === 'run')!.args)).toContain('tarball/fff999');
    expect((await store.byProject(PROJECT))!.baseSha).toBe('fff999');
  });

  it('a reopened machine is charged from its first minute again, not after the minutes the last session paid', async () => {
    const { deps, db } = await asleep();
    const stopped = db.tables.cloud_sandboxes[0];
    stopped.charged_minutes = 40;

    await openSandbox(deps, input());

    expect(db.tables.cloud_sandboxes[0].charged_minutes).toBe(0);
  });

  it('creates fresh from the base snapshot: nothing is resumed', async () => {
    const { deps, provider } = await asleep();
    deps.baseSnapshotId = 'snap_base';

    const opened = await openSandbox(deps, input({ githubToken: 'ghs_2' }));

    expect(opened).toEqual({ outcome: Outcome.Started, sid: 'sid2', state: SandboxState.Installing });
    expect(provider.calls.map((call) => call.op).filter((op) => ['remove', 'create'].includes(op))).toEqual(['create']);
    expect(provider.calls.some((call) => call.op === 'wake')).toBe(false);
    expect(provider.calls.find((call) => call.op === 'create')!.args).toMatchObject({ baseSnapshotId: 'snap_base' });
  });

  it('never reuses the old share: the relay ended it when the host stopped, even if the database still says live', async () => {
    const { deps, store } = await asleep();

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ sid: 'sid2' });
    expect((await store.byProject(PROJECT))!.shareSessionId).toBe('sid2');
  });

  it('starts a fresh share when the old session has ended', async () => {
    const { deps, store, ended } = await asleep();
    ended.add('sid1');

    await openSandbox(deps, input());

    expect((await store.byProject(PROJECT))!.shareSessionId).toBe('sid2');
  });

  it('needs a commit to clone, because the files are not kept', async () => {
    const { deps, provider } = await asleep();

    expect(await openSandbox(deps, input({ sha: null }))).toEqual({ outcome: Outcome.Refused, why: Refusal.NoCommit });
    expect(provider.calls.some((call) => call.op === 'create')).toBe(false);
  });

  it('creates once when two members click at the same time', async () => {
    const { deps, provider } = await asleep();

    await Promise.all([openSandbox(deps, input()), openSandbox(deps, input({ userId: 'bo' }))]);

    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);
  });
});

describe('stopping a sandbox that holds unsaved changes', () => {
  async function running() {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(world.deps, { projectId: PROJECT });

    return { ...world, name: nameOf(ORG, PROJECT) };
  }

  const refusing = [StopCause.User, StopCause.Idle, StopCause.Overdue, StopCause.Swap, StopCause.Credits];
  const forcing = [StopCause.Confirmed, StopCause.Expired, StopCause.Capped, StopCause.Restop, StopCause.Stray];

  it.each(refusing)('refuses to stop on %s, leaves it running, and counts the changes', async (cause) => {
    const { deps, store, provider, name } = await running();
    provider.setChanges(name, 2);

    const result = await stopSandbox(deps, (await store.byProject(PROJECT))!, cause);

    expect(result).toBe(StopResult.Unsaved);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Running);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Running);
  });

  it.each(forcing)('stops on %s whatever it holds', async (cause) => {
    const { deps, store, provider, name } = await running();
    provider.setChanges(name, 2);

    expect(await stopSandbox(deps, (await store.byProject(PROJECT))!, cause)).toBe(StopResult.Stopped);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it.each(refusing)('stops on %s when there is nothing to lose', async (cause) => {
    const { deps, store } = await running();

    expect(await stopSandbox(deps, (await store.byProject(PROJECT))!, cause)).toBe(StopResult.Stopped);
  });
});

describe('stopping with the save-out function', () => {
  async function running() {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    world.provider.setChanges(nameOf(ORG, PROJECT), 2);

    return { ...world, name: nameOf(ORG, PROJECT) };
  }

  const saving = [StopCause.User, StopCause.Idle, StopCause.Overdue, StopCause.Swap, StopCause.Expired, StopCause.Capped];
  const skipping = [StopCause.Restop, StopCause.Stray];

  it.each(saving)('saves the work out before it stops on %s', async (cause) => {
    const { deps, store, provider, name } = await running();
    const saved: string[] = [];
    deps.saveOut = async (row) => (saved.push(row.providerName), true);

    expect(await stopSandbox(deps, (await store.byProject(PROJECT))!, cause)).toBe(StopResult.Stopped);
    expect(saved).toEqual([name]);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it.each(saving)('does not stop on %s when the save fails', async (cause) => {
    const { deps, store, provider, name } = await running();
    deps.saveOut = async () => false;

    expect(await stopSandbox(deps, (await store.byProject(PROJECT))!, cause)).toBe(StopResult.Unsaved);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Running);
  });

  it.each(skipping)('does not save on %s', async (cause) => {
    const { deps, store } = await running();
    let called = 0;
    deps.saveOut = async () => (called++, true);
    await stopSandbox(deps, (await store.byProject(PROJECT))!, cause);

    expect(called).toBe(0);
  });

  it('tries once more on stop anyway, and stops whatever the answer', async () => {
    const { deps, store, provider, name } = await running();
    let called = 0;
    deps.saveOut = async () => (called++, false);

    expect(await stopSandbox(deps, (await store.byProject(PROJECT))!, StopCause.Confirmed)).toBe(StopResult.Stopped);
    expect(called).toBe(1);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('saves the work out when the credits run out, and a reopen starts from what was saved', async () => {
    const { deps, store, provider, name } = await running();
    const saved: string[] = [];
    deps.saveOut = async (row) => (saved.push(row.providerName), true);
    deps.saved = await savedWith({ baseSha: 'abc123', lastSha: 'def456' });

    expect(await stopSandbox(deps, (await store.byProject(PROJECT))!, StopCause.Credits)).toBe(StopResult.Stopped);
    expect(saved).toEqual([name]);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);

    await openSandbox(deps, input({ sha: 'abc123' }));

    expect(provider.calls.filter((call) => call.op === 'run').some((call) => JSON.stringify(call.args).includes('tarball/def456'))).toBe(true);
  });

  it('keeps the machine on when the credits run out and the work could not be saved out', async () => {
    const { deps, store, provider, name } = await running();
    deps.saveOut = async () => false;

    expect(await stopSandbox(deps, (await store.byProject(PROJECT))!, StopCause.Credits)).toBe(StopResult.Unsaved);
    expect(provider.boxes.get(name)!.state).toBe(RunState.Running);
  });

  it('does not call it when nothing is waiting to be saved', async () => {
    const { deps, store, provider, name } = await running();
    provider.setChanges(name, 0);
    let called = 0;
    deps.saveOut = async () => (called++, true);
    await stopSandbox(deps, (await store.byProject(PROJECT))!, StopCause.Capped);

    expect(called).toBe(0);
  });
});

describe('the lease', () => {
  async function running() {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    world.provider.calls.length = 0;

    return world;
  }

  it('extends once for a burst of activity, with the provider and the row agreeing', async () => {
    const { deps, provider, clock, store } = await running();
    clock.nowMs = NOW + 2 * MINUTE;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });
    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    const extensions = provider.calls.filter((call) => call.op === 'extend');
    const row = (await store.byProject(PROJECT))!;
    expect(extensions).toHaveLength(1);
    expect(row.deadlineAtMs).toBe(provider.boxes.get(nameOf(ORG, PROJECT))!.deadlineMs);
    expect(row.deadlineAtMs).toBe(NOW + 2 * MINUTE + IDLE_WINDOW_MS);
    expect(row.lastActivityBy).toBe('ada');
  });

  it('an open inside the stop warning keeps the machine: the person is back, the old deadline is never shown', async () => {
    const { deps, clock, store } = await running();
    const deadline = (await store.byProject(PROJECT))!.deadlineAtMs as number;
    clock.nowMs = deadline - WARNING_LEAD_MS / 2;

    const again = await openSandbox(deps, input());

    expect(again.outcome).toBe(Outcome.Running);
    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, warnInMs: null });
  });

  it('an open after the deadline, before the reaper, keeps the machine too', async () => {
    const { deps, clock, store } = await running();
    clock.nowMs = ((await store.byProject(PROJECT))!.deadlineAtMs as number) + 5_000;

    await openSandbox(deps, input());

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, warnInMs: null });
  });

  it('an open that joins the live share keeps the machine too, the old deadline is never shown', async () => {
    const { deps, clock, store, setFresh } = await running();
    clock.nowMs = ((await store.byProject(PROJECT))!.deadlineAtMs as number) + 5_000;
    setFresh('sid1');

    const again = await openSandbox(deps, input());

    expect(again).toMatchObject({ outcome: Outcome.Running, sid: 'sid1' });
    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, warnInMs: null });
  });

  it('an open that hands the page a new share also keeps the machine, the old deadline is never shown', async () => {
    const { deps, clock, store, relayClosed } = await running();
    clock.nowMs = ((await store.byProject(PROJECT))!.deadlineAtMs as number) + 5_000;
    relayClosed.add('sid1');

    await openSandbox(deps, input());

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, warnInMs: null });
  });

  it('an open after the provider stopped the machine wakes it, without a second machine', async () => {
    const { deps, provider, clock, store } = await running();
    clock.nowMs = ((await store.byProject(PROJECT))!.deadlineAtMs as number) + 5_000;
    provider.kill(nameOf(ORG, PROJECT));

    const again = await openSandbox(deps, input());

    expect(again.outcome).not.toBe(Outcome.Running);
    expect([...provider.boxes.values()].filter((box) => box.state === RunState.Running)).toHaveLength(1);
  });

  it('keeps the relay session fresh when it extends', async () => {
    const { deps, clock, touched } = await running();
    clock.nowMs = NOW + 2 * MINUTE;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    expect(touched).toContain('sid1');
  });

  it('never extends a sandbox whose share has ended: nobody can reach it, so activity there is not real', async () => {
    const { deps, provider, clock, ended } = await running();
    clock.nowMs = NOW + 2 * MINUTE;
    ended.add('sid1');

    expect(await activity(deps, { projectId: PROJECT, userId: 'ada' })).toEqual({ extended: false });
    expect(provider.calls.filter((call) => call.op === 'extend')).toEqual([]);
  });

  it('never extends a sandbox that is not running, and never calls the provider', async () => {
    const { deps, provider, store } = await running();
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Running], SandboxState.Stopped);
    provider.calls.length = 0;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    expect(provider.calls).toEqual([]);
  });

  it('closes the row when the provider says the sandbox is gone, instead of extending', async () => {
    const { deps, provider, clock, store } = await running();
    provider.kill(nameOf(ORG, PROJECT));
    clock.nowMs = NOW + 2 * MINUTE;

    await activity(deps, { projectId: PROJECT, userId: 'ada' });

    expect(provider.calls.filter((call) => call.op === 'extend')).toEqual([]);
    expect((await store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });
});

describe('the status', () => {
  it('moves installing to running when the bootstrap says ready, and shows the warning from the stored deadline', async () => {
    const { deps, provider, clock } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, sid: 'sid1', warnInMs: null });

    clock.nowMs = NOW + SANDBOX_TIMEOUT_MS - 20_000;
    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, warnInMs: 20_000 });
  });

  describe('the steps of an opening', () => {
    const shown = (opening: { steps: { id: string; state: string }[] } | null) => opening?.steps.map((step) => `${step.id}:${step.state}`);

    it('says the files are being got while the bootstrap runs, with the usual time of past first opens', async () => {
      const { deps, provider } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'installing');
      provider.answer('echo host=1', { exitCode: 0, stdout: 'host=0\ninstall=none\nsite=0\nusual {"files":6000,"starting":3000}\n', stderr: '' });

      const status = await statusOf(deps, { projectId: PROJECT });

      expect(shown(status.opening)).toEqual(['waking:done', 'files:active', 'starting:todo', 'ready:todo']);
      expect(status.opening?.steps[1]).toMatchObject({ usualMs: 6000, startedAtMs: NOW });
    });

    it('keeps saying the site is starting once the editor is live and the site is not up', async () => {
      const { deps, provider } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'ready');
      provider.setApp(nameOf(ORG, PROJECT), 'starting');
      provider.answer('echo host=1', { exitCode: 0, stdout: 'host=1\ninstall=done\nsite=0\nmark install 5\nmark installed 9\n', stderr: '' });

      const status = await statusOf(deps, { projectId: PROJECT });

      expect(status).toMatchObject({ state: SandboxState.Running, app: { state: 'starting' } });
      expect(shown(status.opening)).toEqual(['waking:done', 'files:done', 'installing:done', 'starting:active', 'ready:todo']);
    });

    it('logs one timing line when the machine goes live, with the marks the machine kept', async () => {
      const { deps, provider } = setup();
      const lines: string[] = [];
      const log = vi.spyOn(console, 'info').mockImplementation((line: string) => void lines.push(line));
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'ready');
      provider.answer('echo host=1', { exitCode: 0, stdout: 'host=1\ninstall=none\nsite=0\nmark begin 100\nmark first 100\nmark host 2100\n', stderr: '' });

      await statusOf(deps, { projectId: PROJECT });
      await statusOf(deps, { projectId: PROJECT });
      log.mockRestore();

      const timings = lines.map((line) => JSON.parse(line)).filter((line) => line.event === 'cloud_open_timing');
      expect(timings).toEqual([{ event: 'cloud_open_timing', projectId: PROJECT, kind: 'first', toShareMs: 0, machineMs: { toHost: 2000 } }]);
    });

    it('has no steps once the site is up', async () => {
      const { deps, provider } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'ready');
      provider.setApp(nameOf(ORG, PROJECT), 'up');

      expect((await statusOf(deps, { projectId: PROJECT })).opening).toBeNull();
    });

    it('has no steps for a machine that failed', async () => {
      const { deps, provider } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'failed');

      expect((await statusOf(deps, { projectId: PROJECT })).opening).toBeNull();
    });
  });

  it('stays installing while the stage is not ready', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'installing');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Installing });
  });

  it('fails the row when the bootstrap reports a failure, and stops the sandbox', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'failed');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed });
    expect(provider.boxes.get(nameOf(ORG, PROJECT))!.state).toBe(RunState.Stopped);
  });

  it('tells the page why the boot failed: the stage and the last feega line', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'failed:share:feega: share failed: The app does not answer.');
    await statusOf(deps, { projectId: PROJECT });

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'share', failedReason: 'feega: share failed: The app does not answer.' });
  });

  it('fails a woken sandbox whose host could not share, with the reason', async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    const name = nameOf(ORG, PROJECT);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Installing], SandboxState.Starting);
    world.provider.setStage(name, 'failed:share:feega: share failed: the relay refused the connection (410)');

    expect(await statusOf(world.deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'share', failedReason: 'share failed: the relay refused the connection (410)' });
  });

  it.each([SandboxState.Installing, SandboxState.Starting])('fails a sandbox that stays %s past the ceiling', async (state) => {
    const { deps, provider, store, clock } = setup();
    await openSandbox(deps, input());
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Installing], state);
    provider.setStage(nameOf(ORG, PROJECT), 'starting');
    provider.answer('boot_silence', { exitCode: 0, stdout: 'busy', stderr: '' });
    clock.nowMs = NOW + STUCK_MS + 1;

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'timeout', failedReason: expect.stringContaining('15 minutes') });
  });

  it('shows the stage the machine reports: starting once the host is starting, not installing', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'starting');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Starting });
  });

  describe('a boot that makes no progress', () => {
    const STALLED_LINE = 'The machine stopped making progress. Try again.';
    const silence = (provider: ReturnType<typeof setup>['provider'], answer: string) => provider.answer('boot_silence', { exitCode: 0, stdout: answer, stderr: '' });

    it('fails after the stall time with plain words, not after the 15 minute ceiling', async () => {
      const { deps, provider, clock } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'starting');
      silence(provider, 'silent');
      clock.nowMs = NOW + BOOT_STALL_MS + 1;

      expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'stalled', failedReason: STALLED_LINE });
    });

    it('keeps waiting past the stall time while the machine is writing files', async () => {
      const { deps, provider, clock } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'installing');
      silence(provider, 'busy');
      clock.nowMs = NOW + BOOT_STALL_MS * 3;

      expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Installing });
    });

    it('keeps waiting before the stall time, silent or not', async () => {
      const { deps, provider, clock } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'installing');
      silence(provider, 'silent');
      clock.nowMs = NOW + BOOT_STALL_MS - 1;

      expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Installing });
    });

    it('fails a boot whose machine cannot be asked at all, the open that died halfway', async () => {
      const { deps, provider, store, clock } = setup();
      await openSandbox(deps, input());
      const row = (await store.byProject(PROJECT))!;
      await store.move(row.id, [SandboxState.Installing], SandboxState.Creating);
      provider.kill(nameOf(ORG, PROJECT));
      clock.nowMs = NOW + BOOT_STALL_MS + 1;

      expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedReason: STALLED_LINE });
    });

    const bootstraps = (provider: ReturnType<typeof setup>['provider']) => provider.calls.filter((call) => call.op === 'run' && String((call.args as { args?: string[] }).args?.join(' ')).includes('git init -q')).length;

    it('launches the bootstrap again, once, when the open died before the machine started it', async () => {
      const { deps, provider, clock } = setup();
      await openSandbox(deps, input());
      silence(provider, 'silent');
      clock.nowMs = NOW + BOOT_STALL_MS + 1;

      expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Installing });
      expect(bootstraps(provider)).toBe(2);
      expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);
    });

    it('fails when the second launch leaves the machine silent too, and never launches a third', async () => {
      const { deps, provider, clock } = setup();
      await openSandbox(deps, input());
      silence(provider, 'silent');
      clock.nowMs = NOW + BOOT_STALL_MS + 1;
      await statusOf(deps, { projectId: PROJECT });
      clock.nowMs += 1;

      expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'stalled' });
      expect(bootstraps(provider)).toBe(2);
    });

    it('does not launch again a machine that reached a stage', async () => {
      const { deps, provider, clock } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'installing');
      silence(provider, 'silent');
      clock.nowMs = NOW + BOOT_STALL_MS + 1;

      expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'stalled' });
      expect(bootstraps(provider)).toBe(1);
    });

    it('lets the next open rebuild a stalled project instead of waiting on it', async () => {
      const { deps, provider, clock } = setup();
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'starting');
      silence(provider, 'silent');
      clock.nowMs = NOW + BOOT_STALL_MS + 1;
      await statusOf(deps, { projectId: PROJECT });

      const again = await openSandbox(deps, input());

      expect(again.outcome).toBe(Outcome.Started);
    });
  });

  it('keeps waiting before the ceiling', async () => {
    const { deps, provider, clock } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'installing');
    provider.answer('boot_silence', { exitCode: 0, stdout: 'busy', stderr: '' });
    clock.nowMs = NOW + STUCK_MS - 1;

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Installing });
  });

  it('says the app is down, and why, while the sandbox itself is live', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'down:feega: No dev script in package.json (scripts: build).');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, app: { state: 'down', reason: 'feega: No dev script in package.json (scripts: build).' } });
  });

  it('says the app is up when the host reports it answers', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'up');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, app: { state: 'up', reason: null } });
  });

  describe('the keys the app still lacks', () => {
    const lacking = async (stored: Record<string, string>, probe: string) => {
      const { deps, provider } = setup();
      deps.projectEnv = async () => stored;
      await openSandbox(deps, input());
      provider.setStage(nameOf(ORG, PROJECT), 'ready');
      provider.setApp(nameOf(ORG, PROJECT), probe);

      return (await statusOf(deps, { projectId: PROJECT })).app;
    };

    it('leaves out the ones already saved for the project', async () => {
      const app = await lacking({ STRIPE_KEY: 'sk_test_1' }, 'up\nenv:AUTH_SECRET,STRIPE_KEY\nnamed:STRIPE_KEY');

      expect(app).toMatchObject({ state: 'up', env: ['AUTH_SECRET'], named: [] });
    });

    it('never says a saved value in the output the app gave', async () => {
      const app = await lacking({ OTHER_KEY: 'hunter2hunter2' }, 'up\nenv:AUTH_SECRET\noutput:AUTH_SECRET is required, saw hunter2hunter2');

      expect(JSON.stringify(app)).not.toContain('hunter2hunter2');
      expect(app?.output).toContain('AUTH_SECRET is required');
    });
  });

  it('is ready-no-app, not live, when the stage says the share is live but the app is not', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready-no-app');
    provider.setApp(nameOf(ORG, PROJECT), 'down:feega: this repository holds 9 apps: choose one');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Running, readiness: Readiness.NoApp });
  });

  it('is live only while the app answers', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'up');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ readiness: Readiness.Live });
  });

  it('turns ready-no-app when the app dies after the sandbox went live', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    provider.setApp(nameOf(ORG, PROJECT), 'down:The app is not answering');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ readiness: Readiness.NoApp });
  });

  it('asks nothing of the sandbox about the app until it runs', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'installing');

    expect(await statusOf(deps, { projectId: PROJECT })).toMatchObject({ app: null });
  });

  it('is unknown for a project that never opened one', async () => {
    const { deps } = setup();

    expect(await statusOf(deps, { projectId: PROJECT })).toEqual({ capStopsAtMs: null, stoppedByCap: false, state: null, sid: null, deadlineMs: null, warnInMs: null, failedStage: null, failedReason: null, app: null, readiness: null, creditsOutUntilMs: null, saved: null, opening: null });
  });
});

describe('the sandbox name', () => {
  it('is a hash of org and project: stable, short, and not a truncation of either', () => {
    expect(nameOf(ORG, PROJECT)).toBe(nameOf(ORG, PROJECT));
    expect(nameOf(ORG, PROJECT)).toMatch(/^fs-[0-9a-f]{24}$/);
    expect(nameOf(ORG, PROJECT)).not.toBe(nameOf(ORG, '44444444-4444-4444-8444-444444444444'));
  });
});

describe('the app a sandbox opens', () => {
  const runsOf = (calls: { op: string; args?: unknown }[]) => calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));

  it('is named to the host the first time the sandbox boots', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input({ appDir: 'apps/web' }));

    expect(runsOf(provider.calls).join('\n')).toContain('export FEEGA_APP=apps/web');
  });

  it('names the folder that carries the project name to the host, so a repository with several apps opens it without asking', async () => {
    const { deps, provider } = setup();

    await openSandbox(deps, input({ project: { id: PROJECT, name: 'Landing', repo: 'acme/shop' } }));

    expect(runsOf(provider.calls).join('\n')).toContain('elif [ -f landing/package.json ]; then export FEEGA_APP=landing;');
  });

  it('is named to the host again when a stopped sandbox wakes', async () => {
    const { deps, provider, store } = setup();
    await openSandbox(deps, input());
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Installing], SandboxState.Stopped);
    provider.calls.length = 0;

    await openSandbox(deps, input({ appDir: 'apps/docs' }));

    expect(runsOf(provider.calls).join('\n')).toContain('export FEEGA_APP=apps/docs');
  });

  it('restarts the host of a running sandbox on the chosen app', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(deps, { projectId: PROJECT });
    provider.calls.length = 0;

    expect(await switchApp(deps, { projectId: PROJECT, projectName: 'shop', orgId: ORG, userId: 'ada', appDir: 'apps/web' })).toBe(Switched.Restarted);

    const text = runsOf(provider.calls).join('\n');
    expect(text).toContain('export FEEGA_APP=apps/web');
    expect(text).toContain('rm -f /vercel/feega.pid');
  });

  it('restarts the host on a new share session, because the old one is closed for good when the old host stops', async () => {
    const { deps, provider, store, closed } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(deps, { projectId: PROJECT });
    provider.calls.length = 0;

    await switchApp(deps, { projectId: PROJECT, projectName: 'shop', orgId: ORG, userId: 'ada', appDir: 'apps/web' });

    const text = runsOf(provider.calls).join('\n');
    expect(text).toContain('host-sid2');
    expect(text).not.toContain('host-sid1');
    expect((await store.byProject(PROJECT))!.shareSessionId).toBe('sid2');
    expect(closed).toEqual(['sid1']);
  });

  it('restarts the host with the values saved for the project since it started, on the machine that is already running', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(deps, { projectId: PROJECT });
    deps.projectEnv = async () => ({ PUBLIC_SUPABASE_ANON_KEY: 'saved-after-start' });
    provider.calls.length = 0;

    await switchApp(deps, { projectId: PROJECT, projectName: 'shop', orgId: ORG, userId: 'ada', appDir: null });

    const restart = provider.calls.filter((call) => call.op === 'run').at(-1);
    expect(JSON.stringify(restart)).toContain('PUBLIC_SUPABASE_ANON_KEY');
    expect(JSON.stringify(restart)).toContain('/vercel/.feega-app');
    expect(provider.calls.some((call) => call.op === 'create')).toBe(false);
  });

  it('keeps the new session when closing the old one fails', async () => {
    const { deps, provider, store } = setup();
    await openSandbox(deps, input());
    provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(deps, { projectId: PROJECT });
    deps.shares.close = async () => {
      throw new Error('db down');
    };

    expect(await switchApp(deps, { projectId: PROJECT, projectName: 'shop', orgId: ORG, userId: 'ada', appDir: 'apps/web' })).toBe(Switched.Restarted);
    expect((await store.byProject(PROJECT))!.shareSessionId).toBe('sid2');
  });

  it('is not switched when the sandbox is not running', async () => {
    const { deps, provider } = setup();
    await openSandbox(deps, input());
    provider.calls.length = 0;

    expect(await switchApp(deps, { projectId: PROJECT, projectName: 'shop', orgId: ORG, userId: 'ada', appDir: 'apps/web' })).toBe(Switched.NotRunning);
    expect(mutating(provider.calls)).toEqual([]);
  });
});

describe('starting again after a failed start', () => {
  const failedOnce = async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [row.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW });

    return world;
  };

  const ready = async (world: Awaited<ReturnType<typeof failedOnce>>) => {
    const row = (await world.store.byProject(PROJECT))!;
    world.provider.setStage(row.providerName, 'ready');

    return statusOf(world.deps, { projectId: PROJECT });
  };

  it('creates the next machine and leaves the old one alone while the new one boots', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    world.provider.calls.length = 0;

    const opened = await openSandbox(world.deps, input());

    const row = (await world.store.byProject(PROJECT))!;
    expect(opened.outcome).toBe(Outcome.Started);
    expect(world.provider.calls.map((call) => call.op).filter((op) => op === 'remove' || op === 'create')).toEqual(['create']);
    expect(JSON.stringify(world.provider.calls)).not.toContain('rev-parse --is-inside-work-tree');
    expect(row.providerName).toBe(`${old}-b`);
    expect(world.provider.boxes.has(old)).toBe(true);
  });

  it('removes the old machine once the new one is ready and holds the work', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await openSandbox(world.deps, input());

    expect(await ready(world)).toMatchObject({ state: SandboxState.Running });

    expect(world.provider.boxes.has(old)).toBe(false);
    expect(world.provider.boxes.get(`${old}-b`)?.state).toBe(RunState.Running);
  });

  it('keeps the old machine when the new one is ready but does not hold the work', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await openSandbox(world.deps, input());
    world.provider.emptyDisks();

    await ready(world);

    expect(world.provider.boxes.has(old)).toBe(true);
    expect(world.provider.calls.filter((call) => call.op === 'remove')).toEqual([]);
  });

  it('puts the row back on the old name and keeps the old disk when the new boot fails', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await openSandbox(world.deps, input());
    world.provider.setStage(`${old}-b`, 'failed:start:feega: no dev script');

    expect(await statusOf(world.deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'start' });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ providerName: old });
    expect(world.provider.boxes.has(old)).toBe(true);
    expect(world.provider.boxes.has(`${old}-b`)).toBe(false);
  });

  it('keeps the old machine and its disk when the new one cannot be created', async () => {
    const { deps, provider, store } = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    provider.failCreate();
    provider.calls.length = 0;

    await expect(openSandbox(deps, input())).rejects.toThrow('instance limit reached');

    expect(provider.boxes.has(old)).toBe(true);
    expect(provider.calls.filter((call) => call.op === 'remove')).toEqual([]);
    expect(await store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Failed, providerName: old });
  });

  it('says why a create failed in the log, without a secret', async () => {
    const { deps, provider } = await failedOnce();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    provider.failCreate();

    await expect(openSandbox(deps, input())).rejects.toThrow();

    const line = String(logged.mock.calls.find(([text]) => String(text).includes('sandbox_create_failed'))?.[0]);
    expect(line).toContain('instance limit reached');
    expect(line).not.toContain('ghs_1');
    logged.mockRestore();
  });

  it('clears a half-made successor left by an earlier attempt, and goes on', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await world.provider.create({ name: `${old}-b`, tags: {}, timeoutMs: 1000, networkPolicy: 'deny-all' });

    await openSandbox(world.deps, input());
    await ready(world);

    expect((await world.store.byProject(PROJECT))?.providerName).toBe(`${old}-b`);
    expect(world.provider.boxes.has(old)).toBe(false);
  });

  it('goes back to the first name on the next rebuild', async () => {
    const world = await failedOnce();
    const { deps, provider, store } = world;
    const old = nameOf(ORG, PROJECT);
    await openSandbox(deps, input());
    await ready(world);
    const current = (await store.byProject(PROJECT))!;
    await store.move(current.id, [current.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW + 30 * MINUTE });
    deps.nowMs = () => NOW + 2 * 60 * MINUTE;
    provider.clock.nowMs = NOW + 2 * 60 * MINUTE;

    await openSandbox(deps, input());
    await ready(world);

    expect((await store.byProject(PROJECT))?.providerName).toBe(old);
    expect(provider.boxes.has(`${old}-b`)).toBe(false);
  });

  it('is refused after three starts of the same project inside the retry window, whoever asks', async () => {
    const { deps, provider, store, clock } = await failedOnce();
    const row = (await store.byProject(PROJECT))!;
    for (const at of [1, 2]) {
      clock.nowMs = NOW + at * MINUTE;
      await openSandbox(deps, input());
      const current = (await store.byProject(PROJECT))!;
      await store.move(current.id, [current.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: clock.nowMs });
    }
    clock.nowMs = NOW + 3 * MINUTE;
    provider.calls.length = 0;

    const refused = await openSandbox(deps, input({ userId: 'bo' }));

    expect(refused).toEqual({ outcome: Outcome.Refused, why: Refusal.TooManyStarts });
    expect(mutating(provider.calls)).toEqual([]);
    expect(row.id).toBeTruthy();
  });

  it('is allowed again once the window has passed', async () => {
    const { deps, store, clock } = await failedOnce();
    for (const at of [1, 2]) {
      clock.nowMs = NOW + at * MINUTE;
      await openSandbox(deps, input());
      const current = (await store.byProject(PROJECT))!;
      await store.move(current.id, [current.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: clock.nowMs });
    }
    clock.nowMs = NOW + STUCK_MS + 5 * MINUTE;

    expect((await openSandbox(deps, input())).outcome).toBe(Outcome.Started);
  });
});

describe('a failed resume after a rebuild that kept the old machine', () => {
  const rebuiltAndStopped = async () => {
    const world = setup();
    world.deps.kind = ProviderKind.Agent37;
    await openSandbox(world.deps, input());
    const first = (await world.store.byProject(PROJECT))!;
    await world.store.move(first.id, [first.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW });
    await openSandbox(world.deps, input());
    world.provider.emptyDisks();
    const fresh = (await world.store.byProject(PROJECT))!;
    world.provider.setStage(fresh.providerName, 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    const running = (await world.store.byProject(PROJECT))!;
    await world.store.move(running.id, [running.state], SandboxState.Stopped, { stoppedAtMs: NOW });
    world.provider.kill(running.providerName);

    return { ...world, old: nameOf(ORG, PROJECT), current: running.providerName };
  };

  it('keeps the newest machine and its work, and never goes back to the stale one', async () => {
    const world = await rebuiltAndStopped();
    expect(world.provider.boxes.has(world.old)).toBe(true);

    await openSandbox(world.deps, input());
    world.provider.setStage(world.current, 'failed:start:feega: no dev script');
    await statusOf(world.deps, { projectId: PROJECT });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Failed, providerName: world.current });
    expect(world.provider.boxes.has(world.current)).toBe(true);
    expect(world.provider.calls.filter((call) => call.op === 'remove').map((call) => call.name)).not.toContain(world.current);
  });

  it('keeps its own disk when the stale machine was only a leftover of an older attempt', async () => {
    const world = await rebuiltAndStopped();
    world.provider.kill(world.old);

    await openSandbox(world.deps, input());
    world.provider.setStage(world.current, 'failed:start:feega: no dev script');
    await statusOf(world.deps, { projectId: PROJECT });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ providerName: world.current });
    expect(world.provider.boxes.has(world.current)).toBe(true);
  });

  it('keeps its own disk when the resume fails and no other machine exists', async () => {
    const world = await rebuiltAndStopped();
    world.provider.boxes.delete(world.old);

    await openSandbox(world.deps, input());
    world.provider.setStage(world.current, 'failed:start:feega: no dev script');
    await statusOf(world.deps, { projectId: PROJECT });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Failed, providerName: world.current });
    expect(world.provider.boxes.has(world.current)).toBe(true);
  });
});

describe('a repository with capital letters in its name', () => {
  it('opens, fetching the lowercase name, since GitHub names do not care about case', async () => {
    const { deps, provider } = setup();

    const opened = await openSandbox(deps, input({ project: { id: PROJECT, name: 'shop', repo: 'Acme/Shop-Web' } }));

    const script = JSON.stringify(provider.calls.filter((call) => call.op === 'run').map((call) => call.args));
    expect(opened.outcome).toBe(Outcome.Started);
    expect(script).toContain('repos/acme/shop-web/tarball');
    expect(script).not.toContain('Acme');
  });
});

describe('a running sandbox whose share session the relay has closed', () => {
  const running = async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    world.provider.calls.length = 0;
    world.relayClosed.add('sid1');

    return world;
  };

  const runsOf = (calls: { op: string; args?: unknown }[]) => calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));

  it('gets a new share session on opening, and its host restarts with it', async () => {
    const { deps, provider } = await running();

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Running, sid: 'sid2' });
    const text = runsOf(provider.calls).join('\n');
    expect(text).toContain('rm -f /vercel/feega.pid');
    expect(text).toContain('"FEEGA_SHARE_SID":"sid2"');
    expect(text).toContain('host-sid2');
    expect(provider.calls.filter((call) => call.op === 'create')).toEqual([]);
  });

  it('is joined to the new session from then on, and the dead one is closed in the database', async () => {
    const { deps, store, closed } = await running();

    await openSandbox(deps, input());

    expect((await store.byProject(PROJECT))?.shareSessionId).toBe('sid2');
    expect((await statusOf(deps, { projectId: PROJECT })).sid).toBe('sid2');
    expect(closed).toEqual(['sid1']);
  });

  it('is reshared even when the dead session still looks fresh to the database', async () => {
    const { deps, setFresh } = await running();
    setFresh('sid1');

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Running, sid: 'sid2' });
  });

  it('is left alone when the relay answers for the session', async () => {
    const { deps, provider, relayClosed } = await running();
    relayClosed.clear();

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Running, sid: 'sid1' });
    expect(provider.calls.filter((call) => call.op === 'run')).toEqual([]);
  });
});

describe('when every machine of the account is in use', () => {
  it('refuses in plain words, leaves the project failed and not stuck, and keeps the old disk', async () => {
    const { deps, provider, store } = setup();
    await openSandbox(deps, input());
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [row.state], SandboxState.Failed, { failedStage: 'create' });
    provider.create = async () => {
      throw new NoRoom();
    };

    const refused = await openSandbox(deps, input());

    expect(refused).toEqual({ outcome: Outcome.Refused, why: Refusal.NoMachines });
    expect(provider.boxes.has(row.providerName)).toBe(true);
    expect((await store.byProject(PROJECT))?.state).toBe(SandboxState.Failed);
  });

  it('refuses a first open the same way', async () => {
    const { deps, provider } = setup();
    provider.create = async () => {
      throw new NoRoom();
    };

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.NoMachines });
  });
});

describe('a team that is not on the Cloud plan, with every team allowed', () => {
  it('still cannot open a machine, and a team on the plan can', async () => {
    const free = setup({ ...READY_ENV, SANDBOX_ORG_IDS: '*' });
    const paid = setup({ ...READY_ENV, SANDBOX_ORG_IDS: '*' });

    const refused = await openSandbox(free.deps, input({ allowance: { ...ROOMY_ALLOWANCE, onCloudPlan: false } }));
    const opened = await openSandbox(paid.deps, input({ allowance: { ...ROOMY_ALLOWANCE, onCloudPlan: true } }));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Denial.NeedsPlan });
    expect(free.provider.calls.filter((call) => call.op === 'create')).toEqual([]);
    expect(opened.outcome).toBe(Outcome.Started);
  });
});

describe('starting again after a failed start', () => {
  const failedOnce = async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [row.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW });

    return world;
  };

  const ready = async (world: Awaited<ReturnType<typeof failedOnce>>) => {
    const row = (await world.store.byProject(PROJECT))!;
    world.provider.setStage(row.providerName, 'ready');

    return statusOf(world.deps, { projectId: PROJECT });
  };

  it('creates the next machine and leaves the old one alone while the new one boots', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    world.provider.calls.length = 0;

    const opened = await openSandbox(world.deps, input());

    const row = (await world.store.byProject(PROJECT))!;
    expect(opened.outcome).toBe(Outcome.Started);
    expect(world.provider.calls.map((call) => call.op).filter((op) => op === 'remove' || op === 'create')).toEqual(['create']);
    expect(JSON.stringify(world.provider.calls)).not.toContain('rev-parse --is-inside-work-tree');
    expect(row.providerName).toBe(`${old}-b`);
    expect(world.provider.boxes.has(old)).toBe(true);
  });

  it('removes the old machine once the new one is ready and holds the work', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await openSandbox(world.deps, input());

    expect(await ready(world)).toMatchObject({ state: SandboxState.Running });

    expect(world.provider.boxes.has(old)).toBe(false);
    expect(world.provider.boxes.get(`${old}-b`)?.state).toBe(RunState.Running);
  });

  it('keeps the old machine when its last save failed: it may hold the only copy', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    const saved = memorySaved();
    await saved.put(PROJECT, { orgId: ORG, baseSha: 'abc123', autosave: { ...freshAutosave('saved-tree', NOW), seenTree: 'newer-tree', failures: 3 }, ref: '', lastSha: null, held: [], lastError: 'failed' });
    world.deps.saved = saved;
    await openSandbox(world.deps, input());

    await ready(world);

    expect(world.provider.boxes.has(old)).toBe(true);
  });

  it('keeps the old machine until its private files are counted on the new one', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    world.provider.answer('-ge "$size"', { exitCode: 0, stdout: 'missed\n', stderr: '' });
    await openSandbox(world.deps, input());

    await ready(world);

    expect(world.provider.boxes.has(old)).toBe(true);
  });

  it('books the sessions of the old machine before it removes it', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    world.provider.sessionList.set(old, [{ id: 'old-session', startedAtMs: NOW - 3_600_000, stoppedAtMs: NOW - 1_800_000, durationMs: 1_800_000, activeCpuMs: null, ingressBytes: null, egressBytes: null, stopReason: null }]);
    await openSandbox(world.deps, input());

    await ready(world);

    const booked = (await world.store.sessionsSince(ORG, 0)).find((one) => one.providerSessionId === 'old-session');
    expect(booked).toMatchObject({ stoppedAtMs: NOW - 1_800_000, durationMs: 1_800_000 });
    expect(world.provider.boxes.has(old)).toBe(false);
  });

  it('keeps the old machine when the new one is ready but does not hold the work', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await openSandbox(world.deps, input());
    world.provider.emptyDisks();

    await ready(world);

    expect(world.provider.boxes.has(old)).toBe(true);
    expect(world.provider.calls.filter((call) => call.op === 'remove')).toEqual([]);
  });

  it('puts the row back on the old name and keeps the old disk when the new boot fails', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await openSandbox(world.deps, input());
    world.provider.setStage(`${old}-b`, 'failed:start:feega: no dev script');

    expect(await statusOf(world.deps, { projectId: PROJECT })).toMatchObject({ state: SandboxState.Failed, failedStage: 'start' });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ providerName: old });
    expect(world.provider.boxes.has(old)).toBe(true);
    expect(world.provider.boxes.has(`${old}-b`)).toBe(false);
  });

  it('keeps the old machine and its disk when the new one cannot be created', async () => {
    const { deps, provider, store } = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    provider.failCreate();
    provider.calls.length = 0;

    await expect(openSandbox(deps, input())).rejects.toThrow('instance limit reached');

    expect(provider.boxes.has(old)).toBe(true);
    expect(provider.calls.filter((call) => call.op === 'remove')).toEqual([]);
    expect(await store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Failed, providerName: old });
  });

  it('says why a create failed in the log, without a secret', async () => {
    const { deps, provider } = await failedOnce();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    provider.failCreate();

    await expect(openSandbox(deps, input())).rejects.toThrow();

    const line = String(logged.mock.calls.find(([text]) => String(text).includes('sandbox_create_failed'))?.[0]);
    expect(line).toContain('instance limit reached');
    expect(line).not.toContain('ghs_1');
    logged.mockRestore();
  });

  it('clears a half-made successor left by an earlier attempt, and goes on', async () => {
    const world = await failedOnce();
    const old = nameOf(ORG, PROJECT);
    await world.provider.create({ name: `${old}-b`, tags: {}, timeoutMs: 1000, networkPolicy: 'deny-all' });

    await openSandbox(world.deps, input());
    await ready(world);

    expect((await world.store.byProject(PROJECT))?.providerName).toBe(`${old}-b`);
    expect(world.provider.boxes.has(old)).toBe(false);
  });

  it('goes back to the first name on the next rebuild', async () => {
    const world = await failedOnce();
    const { deps, provider, store } = world;
    const old = nameOf(ORG, PROJECT);
    await openSandbox(deps, input());
    await ready(world);
    const current = (await store.byProject(PROJECT))!;
    await store.move(current.id, [current.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW + 30 * MINUTE });
    deps.nowMs = () => NOW + 2 * 60 * MINUTE;
    provider.clock.nowMs = NOW + 2 * 60 * MINUTE;

    await openSandbox(deps, input());
    await ready(world);

    expect((await store.byProject(PROJECT))?.providerName).toBe(old);
    expect(provider.boxes.has(`${old}-b`)).toBe(false);
  });

  it('is refused after three starts of the same project inside the retry window, whoever asks', async () => {
    const { deps, provider, store, clock } = await failedOnce();
    const row = (await store.byProject(PROJECT))!;
    for (const at of [1, 2]) {
      clock.nowMs = NOW + at * MINUTE;
      await openSandbox(deps, input());
      const current = (await store.byProject(PROJECT))!;
      await store.move(current.id, [current.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: clock.nowMs });
    }
    clock.nowMs = NOW + 3 * MINUTE;
    provider.calls.length = 0;

    const refused = await openSandbox(deps, input({ userId: 'bo' }));

    expect(refused).toEqual({ outcome: Outcome.Refused, why: Refusal.TooManyStarts });
    expect(mutating(provider.calls)).toEqual([]);
    expect(row.id).toBeTruthy();
  });

  it('is allowed again once the window has passed', async () => {
    const { deps, store, clock } = await failedOnce();
    for (const at of [1, 2]) {
      clock.nowMs = NOW + at * MINUTE;
      await openSandbox(deps, input());
      const current = (await store.byProject(PROJECT))!;
      await store.move(current.id, [current.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: clock.nowMs });
    }
    clock.nowMs = NOW + STUCK_MS + 5 * MINUTE;

    expect((await openSandbox(deps, input())).outcome).toBe(Outcome.Started);
  });
});

describe('a failed resume after a rebuild that kept the old machine', () => {
  const rebuiltAndStopped = async () => {
    const world = setup();
    world.deps.kind = ProviderKind.Agent37;
    await openSandbox(world.deps, input());
    const first = (await world.store.byProject(PROJECT))!;
    await world.store.move(first.id, [first.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW });
    await openSandbox(world.deps, input());
    world.provider.emptyDisks();
    const fresh = (await world.store.byProject(PROJECT))!;
    world.provider.setStage(fresh.providerName, 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    const running = (await world.store.byProject(PROJECT))!;
    await world.store.move(running.id, [running.state], SandboxState.Stopped, { stoppedAtMs: NOW });
    world.provider.kill(running.providerName);

    return { ...world, old: nameOf(ORG, PROJECT), current: running.providerName };
  };

  it('keeps the newest machine and its work, and never goes back to the stale one', async () => {
    const world = await rebuiltAndStopped();
    expect(world.provider.boxes.has(world.old)).toBe(true);

    await openSandbox(world.deps, input());
    world.provider.setStage(world.current, 'failed:start:feega: no dev script');
    await statusOf(world.deps, { projectId: PROJECT });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Failed, providerName: world.current });
    expect(world.provider.boxes.has(world.current)).toBe(true);
    expect(world.provider.calls.filter((call) => call.op === 'remove').map((call) => call.name)).not.toContain(world.current);
  });

  it('keeps its own disk when the stale machine was only a leftover of an older attempt', async () => {
    const world = await rebuiltAndStopped();
    world.provider.kill(world.old);

    await openSandbox(world.deps, input());
    world.provider.setStage(world.current, 'failed:start:feega: no dev script');
    await statusOf(world.deps, { projectId: PROJECT });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ providerName: world.current });
    expect(world.provider.boxes.has(world.current)).toBe(true);
  });

  it('keeps its own disk when the resume fails and no other machine exists', async () => {
    const world = await rebuiltAndStopped();
    world.provider.boxes.delete(world.old);

    await openSandbox(world.deps, input());
    world.provider.setStage(world.current, 'failed:start:feega: no dev script');
    await statusOf(world.deps, { projectId: PROJECT });

    expect(await world.store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Failed, providerName: world.current });
    expect(world.provider.boxes.has(world.current)).toBe(true);
  });
});

describe('a running sandbox whose share session the relay has closed', () => {
  const running = async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    world.provider.calls.length = 0;
    world.relayClosed.add('sid1');

    return world;
  };

  const runsOf = (calls: { op: string; args?: unknown }[]) => calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));

  it('gets a new share session on opening, and its host restarts with it', async () => {
    const { deps, provider } = await running();

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Running, sid: 'sid2' });
    const text = runsOf(provider.calls).join('\n');
    expect(text).toContain('rm -f /vercel/feega.pid');
    expect(text).toContain('"FEEGA_SHARE_SID":"sid2"');
    expect(text).toContain('host-sid2');
    expect(provider.calls.filter((call) => call.op === 'create')).toEqual([]);
  });

  it('is joined to the new session from then on, and the dead one is closed in the database', async () => {
    const { deps, store, closed } = await running();

    await openSandbox(deps, input());

    expect((await store.byProject(PROJECT))?.shareSessionId).toBe('sid2');
    expect((await statusOf(deps, { projectId: PROJECT })).sid).toBe('sid2');
    expect(closed).toEqual(['sid1']);
  });

  it('is reshared even when the dead session still looks fresh to the database', async () => {
    const { deps, setFresh } = await running();
    setFresh('sid1');

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Running, sid: 'sid2' });
  });

  it('is left alone when the relay answers for the session', async () => {
    const { deps, provider, relayClosed } = await running();
    relayClosed.clear();

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Running, sid: 'sid1' });
    expect(provider.calls.filter((call) => call.op === 'run')).toEqual([]);
  });
});

describe('telling the person their credits are out', () => {
  it('reports until when the machine stays on, and nothing before', async () => {
    const { deps, store } = setup();
    await openSandbox(deps, input());
    expect((await statusOf(deps, { projectId: PROJECT })).creditsOutUntilMs).toBeNull();

    const row = (await store.byProject(PROJECT))!;
    await store.patch(row.id, [row.state], { creditsOutAtMs: 5_000 });

    expect((await statusOf(deps, { projectId: PROJECT })).creditsOutUntilMs).toBe(5_000 + CREDITS_GRACE_MS);
  });
});

describe('reopening a stopped machine that kept its disk', () => {
  async function stopped(kind: ProviderKind) {
    const world = setup();
    world.deps.kind = kind;
    await openSandbox(world.deps, input());
    const name = nameOf(ORG, PROJECT);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Installing], SandboxState.Stopped, { stoppedAtMs: NOW });
    world.provider.kill(name);
    world.provider.calls.length = 0;

    return { ...world, name };
  }

  const ops = (calls: { op: string }[]) => calls.map((call) => call.op);

  it('starts the stopped machine again and removes nothing, so chats and caches are still there', async () => {
    const { deps, provider, store, name } = await stopped(ProviderKind.Agent37);

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
    expect(ops(provider.calls)).toContain('start');
    expect(ops(provider.calls)).not.toContain('remove');
    expect(ops(provider.calls)).not.toContain('create');
    expect(provider.boxes.get(name)!.state).toBe(RunState.Running);
    expect((await store.byProject(PROJECT))!.baseSha).toBe('abc123');
  });

  it('that never got its files is not woken as it is: a new machine fetches them', async () => {
    const { deps, provider, store, name } = await stopped(ProviderKind.Agent37);
    provider.stillFetching();

    await openSandbox(deps, input());

    expect(ops(provider.calls)).toContain('create');
    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect((await store.byProject(PROJECT))).toMatchObject({ state: SandboxState.Installing, providerName: `${name}-b` });
  });

  it('that a newer image replaces hands its private files over and goes to sleep again', async () => {
    const { deps, provider, name } = await stopped(ProviderKind.Agent37);
    deps.host = { spec: '/vercel/feega-host-new.tgz' };
    provider.answer('cat /vercel/.feega-private.list', { exitCode: 0, stdout: '5 .feega/chats/a.json\n', stderr: '' });
    provider.answer('.feega/chats', { exitCode: 0, stdout: '0\n', stderr: '' });
    provider.answer('chat-images', { exitCode: 0, stdout: '0\n', stderr: '' });

    await openSandbox(deps, input());

    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect(provider.boxes.get(`${name}-b`)!.files.get('/vercel/.feega-private.list')).toBe('5 .feega/chats/a.json\n');
  });

  it('wipes the last run before the row says starting, so its ready stage and share line are never read as this start (production, 23 December 2026)', async () => {
    const { deps, provider, name } = await stopped(ProviderKind.Agent37);
    provider.setStage(name, 'ready');

    await openSandbox(deps, input());

    const order = provider.calls.map((call) => call.op);
    const wipe = provider.calls.findIndex((call) => call.op === 'run' && JSON.stringify(call.args).includes('rm -f /vercel/.feega-stage /vercel/feega.log /vercel/feega.pid'));
    expect(wipe).toBeGreaterThan(order.indexOf('start'));
    expect(wipe).toBeLessThan(order.indexOf('extend'));
    expect((await statusOf(deps, { projectId: PROJECT })).state).toBe(SandboxState.Starting);
  });

  it('stays starting while the relay does not have the host of this session, even when the machine says ready', async () => {
    const { deps, provider, name, hostMissing } = await stopped(ProviderKind.Agent37);
    const opened = await openSandbox(deps, input());
    hostMissing.add((opened as { sid: string }).sid);
    provider.setStage(name, 'ready');

    expect((await statusOf(deps, { projectId: PROJECT })).state).toBe(SandboxState.Starting);

    hostMissing.clear();

    expect((await statusOf(deps, { projectId: PROJECT })).state).toBe(SandboxState.Running);
  });

  it('reports a running machine as starting for a moment when its host is missing, never as a ready editor', async () => {
    const { deps, provider, name, hostMissing } = await stopped(ProviderKind.Agent37);
    const opened = await openSandbox(deps, input());
    provider.setStage(name, 'ready');
    expect((await statusOf(deps, { projectId: PROJECT })).state).toBe(SandboxState.Running);

    hostMissing.add((opened as { sid: string }).sid);

    expect((await statusOf(deps, { projectId: PROJECT })).state).toBe(SandboxState.Starting);
  });

  describe('when GitHub moved on since the machine was stopped', () => {
    const MOVED = 'fff999';
    const archive = (issued: unknown[]): Deps['archive'] => ({ url: 'https://oh.feega.app/api/v1/cloud/sandbox/tarball', issue: async (ask) => (issued.push(ask), 'tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx') });
    const report = (over: Record<string, unknown> = {}) => ({ exitCode: 0, stdout: `feega-update:${JSON.stringify({ clashes: [], installDirs: [], written: [], removed: [], ...over })}\n`, stderr: '' });
    const scripts = (calls: { op: string; args?: unknown }[]) => calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));

    it('keeps the disk and brings only the changed files in, fetching the old and the new commit', async () => {
      const { deps, provider, store, name } = await stopped(ProviderKind.Agent37);
      const issued: unknown[] = [];
      deps.archive = archive(issued);
      provider.answer('update-old.tgz', report());

      const opened = await openSandbox(deps, input({ sha: MOVED }));

      expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
      expect(ops(provider.calls)).not.toContain('remove');
      expect(ops(provider.calls)).not.toContain('create');
      expect(provider.boxes.get(name)!.state).toBe(RunState.Running);
      expect(issued).toEqual(expect.arrayContaining([{ orgId: ORG, repo: 'acme/shop', sha: 'abc123' }, { orgId: ORG, repo: 'acme/shop', sha: MOVED }]));
      expect((await store.byProject(PROJECT))!.baseSha).toBe(MOVED);
    });

    describe('with a route that sends only the changed files', () => {
      const withDelta = (issued: unknown[]): Deps['archive'] => ({ ...archive(issued)!, deltaUrl: 'https://oh.feega.app/api/v1/cloud/sandbox/delta' });

      it('asks for the new commit alone and leaves the two archives', async () => {
        const { deps, provider, store } = await stopped(ProviderKind.Agent37);
        const issued: unknown[] = [];
        deps.archive = withDelta(issued);
        provider.answer('update-delta.json', report());

        await openSandbox(deps, input({ sha: MOVED }));

        expect(issued).toEqual([{ orgId: ORG, repo: 'acme/shop', sha: MOVED }]);
        expect(scripts(provider.calls).some((script) => script.includes('/delta?repo=acme/shop&from=abc123&to=fff999'))).toBe(true);
        expect(scripts(provider.calls).some((script) => script.includes('update-old.tgz'))).toBe(false);
        expect((await store.byProject(PROJECT))!.baseSha).toBe(MOVED);
      });

      it('goes on with the two archives when the changed files cannot be had', async () => {
        const { deps, provider, store } = await stopped(ProviderKind.Agent37);
        deps.archive = withDelta([]);
        provider.answer('update-delta.json', { exitCode: 3, stdout: '', stderr: '' });
        provider.answer('update-old.tgz', report());

        await openSandbox(deps, input({ sha: MOVED }));

        expect(scripts(provider.calls).some((script) => script.includes('update-old.tgz'))).toBe(true);
        expect((await store.byProject(PROJECT))!.baseSha).toBe(MOVED);
      });

      it('uses the GitHub tree of the old commit instead of downloading the old archive when the delta fails', async () => {
        const { deps, provider, store } = await stopped(ProviderKind.Agent37);
        const issued: unknown[] = [];
        deps.archive = withDelta(issued);
        deps.github = async () => ({ baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: 'sha-a', size: 10 }] }) as never;
        provider.answer('update-delta.json', { exitCode: 3, stdout: '', stderr: '' });
        provider.answer('update-old-shas.json', report());

        await openSandbox(deps, input({ sha: MOVED }));

        expect(provider.calls.some((call) => call.op === 'write' && call.args === '/vercel/update-old-shas.json')).toBe(true);
        expect(issued).toEqual([{ orgId: ORG, repo: 'acme/shop', sha: MOVED }, { orgId: ORG, repo: 'acme/shop', sha: MOVED }]);
        expect(scripts(provider.calls).some((script) => script.includes('update-old.tgz'))).toBe(false);
        expect(scripts(provider.calls).some((script) => script.includes('update-new.tgz'))).toBe(true);
        expect((await store.byProject(PROJECT))!.baseSha).toBe(MOVED);
      });

      it.each([
        ['*.bat text eol=crlf', true],
        ['*.psd filter=lfs diff=lfs merge=lfs -text', true],
        ['VERSION export-subst', true],
        ['* text=auto\n*.png binary', false]
      ])('compares the two archives when git changes files on the way out, %s', async (attributes, archives) => {
        const { deps, provider } = await stopped(ProviderKind.Agent37);
        deps.archive = withDelta([]);
        deps.github = async () => ({
          baseEntries: async () => [{ path: 'web/.gitattributes', mode: '100644', sha: 'sha-g', size: 10 }],
          readBlob: async () => Buffer.from(attributes).toString('base64')
        }) as never;
        provider.answer('update-delta.json', { exitCode: 3, stdout: '', stderr: '' });
        provider.answer('update-old-shas.json', report());
        provider.answer('update-old.tgz', report());

        await openSandbox(deps, input({ sha: MOVED }));

        expect(scripts(provider.calls).some((script) => script.includes('update-old.tgz'))).toBe(archives);
      });

      it('downloads both archives in parallel when the GitHub tree is truncated or unavailable', async () => {
        const { deps, provider, store } = await stopped(ProviderKind.Agent37);
        deps.archive = withDelta([]);
        deps.github = async () => ({ baseEntries: async () => { throw new Error('truncated'); } }) as never;
        provider.answer('update-delta.json', { exitCode: 3, stdout: '', stderr: '' });
        provider.answer('update-old.tgz', report());

        await openSandbox(deps, input({ sha: MOVED }));

        const full = scripts(provider.calls).find((script) => script.includes('update-old.tgz'));
        expect(full).toContain('OLD_JOB=$!');
        expect(full).toContain('NEW_JOB=$!');
        expect((await store.byProject(PROJECT))!.baseSha).toBe(MOVED);
      });
    });

    it('starts the host only after the files are in', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      provider.answer('update-old.tgz', report());

      await openSandbox(deps, input({ sha: MOVED }));

      const run = scripts(provider.calls);
      expect(run.findIndex((script) => script.includes('update-old.tgz'))).toBeLessThan(run.findIndex((script) => script.includes('nohup node')));
    });

    it('tells the person what kept both versions, and keeps the unsaved work notes it had', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      deps.saved = await savedWith({ baseSha: 'abc123', lastSha: null });
      provider.answer('update-old.tgz', report({ clashes: [{ path: 'src/a.ts', copy: 'src/a.from-github.ts', what: 'both-changed' }] }));

      await openSandbox(deps, input({ sha: MOVED }));

      const saved = (await deps.saved.get(PROJECT))!;
      expect(saved.clashes).toEqual([{ path: 'src/a.ts', copy: 'src/a.from-github.ts', what: 'both-changed' }]);
      expect(saved.baseSha).toBe(MOVED);
    });

    it('opens on the old version and says so when the new one cannot be fetched', async () => {
      const { deps, provider, store, name } = await stopped(ProviderKind.Agent37);
      deps.saved = await savedWith({ baseSha: 'abc123', lastSha: null });
      provider.answer('update-old.tgz', { exitCode: 3, stdout: '', stderr: '' });

      const opened = await openSandbox(deps, input({ sha: MOVED }));

      expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
      expect(ops(provider.calls)).not.toContain('remove');
      expect(provider.boxes.get(name)!.state).toBe(RunState.Running);
      expect((await store.byProject(PROJECT))!.baseSha).toBe('abc123');
      expect((await deps.saved.get(PROJECT))!.clashes).toEqual([{ path: '', copy: null, what: 'behind' }]);
    });

    it('installs again, in place, only when a lockfile or a package.json changed', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      provider.answer('update-old.tgz', report({ installDirs: ['apps/web'] }));

      await openSandbox(deps, input({ sha: MOVED }));

      const host = scripts(provider.calls).find((script) => script.includes('nohup node'))!;
      expect(host).toContain('/vercel/app/apps/web');
      expect(host.indexOf('install')).toBeLessThan(host.indexOf('nohup node'));
    });

    it('does not install when only source files changed', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      provider.answer('update-old.tgz', report({ written: ['src/a.ts'] }));

      await openSandbox(deps, input({ sha: MOVED }));

      expect(scripts(provider.calls).find((script) => script.includes('nohup node'))).not.toContain('npm install');
    });

    it('rebuilds instead when a computer carried work that the disk does not have', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      deps.env = { ...deps.env, CARRY_ON: '1' };

      await openSandbox(deps, input({ sha: MOVED }));

      expect(ops(provider.calls)).toEqual(expect.arrayContaining(['create']));
    });
  });

  describe('the host package written on the row', () => {
    const TARBALL = '/vercel/feega-host-0.9.1-g.tgz';

    it('is updated when a stopped machine starts again, so a stale marker shows', async () => {
      const { deps, provider, name, store } = await stopped(ProviderKind.Agent37);
      deps.host = { spec: TARBALL };
      provider.boxes.get(name)!.files.set(TARBALL, 'tgz');
      const row = (await store.byProject(PROJECT))!;
      await store.patch(row.id, [SandboxState.Stopped], { hostVersion: 'feega@0.6.6' });

      await openSandbox(deps, input());

      expect((await store.byProject(PROJECT))?.hostVersion).toBe(TARBALL);
    });

    it('is updated when a machine is made new', async () => {
      const { deps, store } = setup();
      deps.host = { spec: TARBALL };

      await openSandbox(deps, input());

      expect((await store.byProject(PROJECT))?.hostVersion).toBe(TARBALL);
    });
  });

  describe('with a host package that is a tarball of the template image', () => {
    const TARBALL = '/vercel/feega-host-0.9.1-c.tgz';

    it('resumes when the tarball is on the disk', async () => {
      const { deps, provider, name } = await stopped(ProviderKind.Agent37);
      deps.host = { spec: TARBALL };
      provider.boxes.get(name)!.files.set(TARBALL, 'tgz');

      await openSandbox(deps, input());

      expect(ops(provider.calls)).not.toContain('remove');
      expect(ops(provider.calls)).not.toContain('create');
    });

    it('rebuilds from the saved work instead of running the old host when an older machine does not have it and downloading fails', async () => {
      const { deps, provider, name } = await stopped(ProviderKind.Agent37);
      deps.host = { spec: TARBALL };
      deps.baseSnapshotId = 'snap_base';
      provider.answer('npm pack feega@0.9.1', { exitCode: 1, stdout: '', stderr: 'offline' });

      const opened = await openSandbox(deps, input());

      expect(ops(provider.calls)).toEqual(expect.arrayContaining(['start', 'create']));
      expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Installing });
      expect(provider.calls.some((call) => call.op === 'run' && JSON.stringify(call.args).includes('nohup node') && call.name === name)).toBe(false);
    });

    it('downloads the host tarball when missing on an older machine and keeps the disk', async () => {
      const { deps, provider, name } = await stopped(ProviderKind.Agent37);
      deps.host = { spec: TARBALL };
      provider.answer('npm pack feega@0.9.1', { exitCode: 0, stdout: '', stderr: '' });

      const opened = await openSandbox(deps, input());

      expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
      expect(ops(provider.calls)).not.toContain('remove');
      expect(ops(provider.calls)).not.toContain('create');
      const scripts = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
      expect(scripts.some((script) => script.includes('npm pack feega@0.9.1') && script.includes(TARBALL))).toBe(true);
      expect(provider.calls.some((call) => call.op === 'write' && call.name === name && call.args === TARBALL)).toBe(false);
    });

    it('rebuilds when downloading the missing host tarball fails with any non-zero exit code', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      deps.host = { spec: TARBALL };
      provider.answer('npm pack feega@0.9.1', { exitCode: 1, stdout: '', stderr: 'network error' });

      const opened = await openSandbox(deps, input());

      expect(ops(provider.calls)).toEqual(expect.arrayContaining(['start', 'create']));
      expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Installing });
    });

    it('rebuilds when the missing host tarball path does not match the version pattern', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      deps.host = { spec: '/vercel/custom-host.tgz' };

      const opened = await openSandbox(deps, input());

      expect(ops(provider.calls)).toEqual(expect.arrayContaining(['start', 'create']));
      expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Installing });
      const scripts = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
      expect(scripts.some((script) => script.includes('npm pack'))).toBe(false);
    });

    it('keeps the disk without running host upgrade when host bytes are set', async () => {
      const { deps, provider } = await stopped(ProviderKind.Agent37);
      deps.host = { spec: TARBALL, bytes: Buffer.from('host-tarball-bytes') };

      const opened = await openSandbox(deps, input());

      expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
      expect(ops(provider.calls)).not.toContain('remove');
      expect(ops(provider.calls)).not.toContain('create');
      const scripts = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
      expect(scripts.some((script) => script.includes('npm pack'))).toBe(false);
      expect(scripts.some((script) => script.includes('npm install --prefix /vercel/feegahost'))).toBe(false);
    });
  });

  it("gets today's host and a fresh share session on the old disk", async () => {
    const { deps, provider } = await stopped(ProviderKind.Agent37);

    await openSandbox(deps, input());

    const scripts = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
    expect(scripts.some((script) => script.includes('npm install --prefix /vercel/feegahost') && script.includes('feega@0.5.9'))).toBe(true);
    expect(scripts.some((script) => script.includes('nohup node'))).toBe(true);
    expect(scripts.some((script) => script.includes('/api/v1/cloud/sandbox/settled'))).toBe(true);
  });

  it('creates again on a provider whose stop loses the disk', async () => {
    const { deps, provider } = await stopped(ProviderKind.Vercel);

    await openSandbox(deps, input());

    expect(ops(provider.calls)).toContain('create');
    expect(ops(provider.calls)).not.toContain('start');
  });

  it('creates again when the provider no longer has the machine', async () => {
    const { deps, provider, name } = await stopped(ProviderKind.Agent37);
    provider.boxes.delete(name);

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Started });
    expect(ops(provider.calls)).toContain('create');
  });

  it('creates again when starting it fails', async () => {
    const { deps, provider } = await stopped(ProviderKind.Agent37);
    provider.failStart();

    await openSandbox(deps, input());

    expect(ops(provider.calls)).toEqual(expect.arrayContaining(['start', 'create']));
  });
});

describe('stopping a machine that does not answer', () => {
  const silent = async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.run = async () => Promise.reject(new Error('no answer'));
    world.deps.saveOut = async () => false;

    return { ...world, row: (await world.store.byProject(PROJECT))! };
  };

  it('is refused to a person while the work may be on it', async () => {
    const { deps, row } = await silent();

    expect(await stopSandbox(deps, row, StopCause.User)).toBe(StopResult.Unsaved);
  });

  it('goes through when it was held long enough', async () => {
    const { deps, provider, row } = await silent();

    expect(await stopSandbox(deps, row, StopCause.Forced)).toBe(StopResult.Stopped);
    expect(provider.boxes.get(row.providerName)!.state).toBe(RunState.Stopped);
  });
});

describe('a stop that arrives while the machine is being made', () => {
  type World = ReturnType<typeof setup>;

  const stopAt = (world: World, moment: 'create' | 'run') => {
    const act = world.provider[moment].bind(world.provider) as (...args: unknown[]) => Promise<never>;
    let sent = false;
    (world.provider as unknown as Record<string, unknown>)[moment] = async (...args: unknown[]) => {
      const command = args[1] as { detached?: boolean } | undefined;
      if (sent || (moment === 'run' && !command?.detached)) {
        return act(...args);
      }

      sent = true;
      const made = moment === 'create' ? await act(...args) : null;
      await stopSandbox(world.deps, (await world.store.byProject(PROJECT))!, StopCause.User);

      return made ?? act(...args);
    };
  };

  it.each(['create', 'run'] as const)('ends stopped, never failed, with no machine left on: during %s', async (moment) => {
    const world = setup();
    stopAt(world, moment);

    const opened = await openSandbox(world.deps, input());

    expect(opened.outcome).toBe(Outcome.Busy);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
    expect([...world.provider.boxes.values()].filter((box) => box.state === RunState.Running)).toEqual([]);
  });

  it('goes back to the old machine when it was replacing one, and keeps it', async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    const first = (await world.store.byProject(PROJECT))!;
    await world.store.move(first.id, [first.state], SandboxState.Failed, { failedStage: 'starting', stoppedAtMs: NOW });
    stopAt(world, 'run');

    await openSandbox(world.deps, input({ sha: 'def456' }));

    expect(await world.store.byProject(PROJECT)).toMatchObject({ state: SandboxState.Stopped, providerName: first.providerName, baseSha: first.baseSha });
    expect([...world.provider.boxes.keys()]).toEqual([first.providerName]);
  });
});

const LIVE_STATES = [SandboxState.Creating, SandboxState.Installing, SandboxState.Starting, SandboxState.Running, SandboxState.Warning, SandboxState.Stopping];

describe.each(LIVE_STATES)('stopping a machine whose row says %s', (state) => {
  const inState = async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    const first = (await world.store.byProject(PROJECT))!;
    await world.store.patch(first.id, [first.state], { state } as never);
    const saves: string[] = [];
    world.deps.saveOut = async (row) => (saves.push(row.providerName), true);

    return { ...world, saves, row: { ...(await world.store.byProject(PROJECT))!, state } };
  };

  it.each(Object.values(StopCause))('never saves before the files were fetched, whatever asked for it: %s', async (cause) => {
    const { deps, provider, row, saves } = await inState();
    provider.stillFetching();

    await stopSandbox(deps, row, cause);

    expect(saves).toEqual([]);
    expect(provider.boxes.get(row.providerName)!.state).toBe(RunState.Stopped);
  });

  it.each([StopCause.User, StopCause.Confirmed, StopCause.Swap, StopCause.Idle, StopCause.Overdue, StopCause.Expired, StopCause.Capped, StopCause.Forced])('saves first once they were, and stays on when that fails for a person: %s', async (cause) => {
    const { deps, provider, row, saves } = await inState();
    provider.setChanges(row.providerName, 2);

    await stopSandbox(deps, row, cause);

    expect(saves).toEqual([row.providerName]);
  });
});

describe('waking an asleep machine in place', () => {
  const HOURS = 3_600_000;
  const MOVED = 'fff999';
  const scripts = (calls: { op: string; args?: unknown }[]) => calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
  const ops = (calls: { op: string }[]) => calls.map((call) => call.op);
  const report = (over: Record<string, unknown> = {}) => ({ exitCode: 0, stdout: `feega-update:${JSON.stringify({ clashes: [], installDirs: [], written: [], removed: [], ...over })}\n`, stderr: '' });
  const rejoinCalls = (calls: { op: string; args?: unknown }[]) => calls.filter((call) => call.op === 'run' && JSON.stringify(call.args).includes('/__feega/rejoin'));

  async function asleep(over: { hostVersion?: string; asStopped?: boolean; changes?: number } = {}) {
    const world = setup();
    world.deps.kind = ProviderKind.Agent37;
    await openSandbox(world.deps, input());
    const name = nameOf(ORG, PROJECT);
    world.provider.setStage(name, 'ready');
    await statusOf(world.deps, { projectId: PROJECT });
    if (over.changes) {
      world.provider.setChanges(name, over.changes);
    }
    const row = (await world.store.byProject(PROJECT))!;
    if (over.asStopped) {
      await world.provider.stop(name);
      await world.store.move(row.id, [row.state], SandboxState.Stopped, { stoppedAtMs: NOW });
    } else {
      await world.provider.sleep(name);
      await world.store.move(row.id, [row.state], SandboxState.Stopped, { stoppedAtMs: NOW });
    }
    if (over.hostVersion) {
      await world.store.patch(row.id, [SandboxState.Stopped], { hostVersion: over.hostVersion });
    }
    world.provider.calls.length = 0;

    return { ...world, name };
  }

  it('keeps the host process alive on the new share with no restart', async () => {
    const { deps, provider, name } = await asleep();

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
    expect(rejoinCalls(provider.calls)).toHaveLength(1);
    expect(scripts(provider.calls).some((script) => script.includes('nohup node'))).toBe(false);
    expect(scripts(provider.calls).some((script) => script.includes('rm -f /vercel/.feega-stage /vercel/feega.log /vercel/feega.pid'))).toBe(false);
    expect(provider.boxes.get(name)!.asleep).toBe(false);
  });

  it('adds OpenCode in the background when the machine is older than the image that has it', async () => {
    const { deps, provider } = await asleep();

    await openSandbox(deps, input());

    const added = provider.calls.filter((call) => call.op === 'run' && JSON.stringify(call.args).includes('npm i -g opencode-ai@'));
    expect(added).toHaveLength(1);
    expect(JSON.stringify(added[0].args)).toContain('>/dev/null 2>&1 &');
  });

  it('opens the project even when OpenCode cannot be added', async () => {
    const { deps, provider } = await asleep();
    const run = provider.run.bind(provider);
    provider.run = async (name, command) => {
      if (command.args?.join(' ').includes('opencode-ai@')) {
        return run(name, { ...command, args: command.args.map((arg) => arg.replace('opencode-ai@', 'missing-opencode-ai@')) });
      }

      return run(name, command);
    };

    expect(await openSandbox(deps, input())).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
  });

  it('falls back to a restart when the host process or site is silent', async () => {
    const { deps, provider } = await asleep();
    provider.answer('/__feega/rejoin', { exitCode: 14, stdout: '', stderr: '' });

    await openSandbox(deps, input());

    expect(rejoinCalls(provider.calls)).toHaveLength(1);
    expect(scripts(provider.calls).some((script) => script.includes('nohup node'))).toBe(true);
  });

  it('falls back to a restart when the host version differs', async () => {
    const { deps, provider } = await asleep({ hostVersion: 'feega@0.4.0' });

    await openSandbox(deps, input());

    expect(rejoinCalls(provider.calls)).toHaveLength(0);
    expect(scripts(provider.calls).some((script) => script.includes('nohup node'))).toBe(true);
  });

  it('falls back to a restart when the machine was stopped instead of asleep', async () => {
    const { deps, provider } = await asleep({ asStopped: true });

    await openSandbox(deps, input());

    expect(rejoinCalls(provider.calls)).toHaveLength(0);
    expect(scripts(provider.calls).some((script) => script.includes('nohup node'))).toBe(true);
  });

  it('keeps unsaved edits on disk and does not overwrite or remove them', async () => {
    const { deps, provider, name } = await asleep({ changes: 3 });

    await openSandbox(deps, input());

    expect(provider.boxes.get(name)!.changes).toBe(3);
    expect(ops(provider.calls)).not.toContain('remove');
    expect(ops(provider.calls)).not.toContain('create');
    expect(rejoinCalls(provider.calls)).toHaveLength(1);
  });

  it('closes the old share session and mints a new one so a second person cannot use the old session', async () => {
    const { deps, provider, store, closed, started } = await asleep();
    const first = (await store.byProject(PROJECT))!.shareSessionId;
    expect(first).toBe('sid1');

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ sid: 'sid2' });
    expect((await store.byProject(PROJECT))!.shareSessionId).toBe('sid2');
    expect(closed).toContain('sid1');
    const body = JSON.parse((rejoinCalls(provider.calls)[0].args as { env: Record<string, string> }).env.FEEGA_REJOIN_BODY);
    expect(started.at(-1)).toMatchObject({ projectId: PROJECT });
    expect(body).toMatchObject({ sid: 'sid2', url: 'https://sid2.feega.cloud', hostToken: expect.stringContaining('host-sid2-') });
    expect(body.hostToken).not.toContain('sid1');
  });

  it('closes the new share when the credential fails on a wake', async () => {
    const { deps } = await asleep();
    const opened: string[] = [];
    const closed: string[] = [];
    const { start, close } = deps.shares;
    deps.shares.start = async (...args) => {
      const share = await start(...args);
      opened.push(share.sid);

      return share;
    };
    deps.shares.close = async (...args) => {
      closed.push(args[0]);

      return close(...args);
    };
    deps.credential = async () => {
      throw new Error('cred down');
    };

    await expect(openSandbox(deps, input())).rejects.toThrow();

    expect(opened).toHaveLength(1);
    expect(closed).toContain(opened[0]);
  });

  it('mints the credential early and runs update, billing record and rejoin in order', async () => {
    const { deps, provider } = await asleep();
    const order: string[] = [];
    deps.credential = async () => (order.push('credential'), { token: 't', expiresAtMs: NOW + HOURS });
    const origRun = provider.run.bind(provider);
    provider.run = async (name, command) => {
      const text = command.args?.join(' ') ?? '';
      if (text.includes('update-delta.json') || text.includes('update-old.tgz')) {
        order.push('update');
      }
      if (text.includes('/__feega/rejoin')) {
        order.push('rejoin');
      }

      return origRun(name, command);
    };
    const origBook = deps.store.book.bind(deps.store);
    deps.store.book = async (session) => {
      order.push('book');

      return origBook(session);
    };
    deps.archive = { url: 'https://oh.feega.app/api/v1/cloud/sandbox/tarball', deltaUrl: 'https://oh.feega.app/api/v1/cloud/sandbox/delta', issue: async () => 'tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx' };
    provider.answer('update-delta.json', report({ written: ['src/a.ts'] }));

    await openSandbox(deps, input({ sha: MOVED }));

    expect(order).toEqual(['credential', 'update', 'book', 'rejoin']);
  });

  it('restarts when the update needs an install', async () => {
    const { deps, provider } = await asleep();
    deps.archive = { url: 'https://oh.feega.app/api/v1/cloud/sandbox/tarball', deltaUrl: 'https://oh.feega.app/api/v1/cloud/sandbox/delta', issue: async () => 'tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx' };
    provider.answer('update-delta.json', report({ installDirs: ['.'] }));

    await openSandbox(deps, input({ sha: MOVED }));

    expect(rejoinCalls(provider.calls)).toHaveLength(0);
    expect(scripts(provider.calls).some((script) => script.includes('nohup node'))).toBe(true);
  });

  it.each([
    { written: ['.env'] },
    { written: ['apps/web/vite.config.ts'] },
    { written: ['tsconfig.json'] },
    { written: ['package.json'] },
    { removed: ['next.config.mjs'] }
  ])('restarts when the update touches what the site reads only at its start, %o', async (over) => {
    const { deps, provider } = await asleep();
    deps.archive = { url: 'https://oh.feega.app/api/v1/cloud/sandbox/tarball', deltaUrl: 'https://oh.feega.app/api/v1/cloud/sandbox/delta', issue: async () => 'tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx' };
    provider.answer('update-delta.json', report(over));

    await openSandbox(deps, input({ sha: MOVED }));

    expect(rejoinCalls(provider.calls)).toHaveLength(0);
    expect(scripts(provider.calls).some((script) => script.includes('nohup node'))).toBe(true);
  });

  it('sends a different env print when project env vars change', async () => {
    const { deps, provider, store, name } = await asleep();
    deps.projectEnv = async () => ({ STRIPE_KEY: 'sk_1' });
    await openSandbox(deps, input());
    const first = (rejoinCalls(provider.calls)[0].args as { env: Record<string, string> }).env.FEEGA_ENV_PRINT;
    expect(first).toMatch(/^[0-9a-f]{64}$/);

    await provider.sleep(name);
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [row.state], SandboxState.Stopped, { stoppedAtMs: NOW });
    deps.projectEnv = async () => ({ STRIPE_KEY: 'sk_2' });
    provider.calls.length = 0;

    await openSandbox(deps, input());

    const second = (rejoinCalls(provider.calls)[0].args as { env: Record<string, string> }).env.FEEGA_ENV_PRINT;
    expect(second).not.toBe(first);
  });
});

describe('refusal priority when open checks run together', () => {
  it('returns cloud_full before cap_daily when both are true at once', async () => {
    const { deps, store, provider } = setup({ ...READY_ENV, SANDBOX_DAILY_CAP_USD: '0.01' });
    const row = (await store.insert({ orgId: ORG, projectId: 'other', providerName: 'fs-x', region: 'fra1', repo: 'a/b', shareSessionId: null, hostVersion: '1', createdBy: 'ada', baseSha: null }, NOW))!;
    await store.book({ providerSessionId: 's', sandboxId: row.id, orgId: ORG, projectId: 'other', startedAtMs: NOW - MINUTE, stoppedAtMs: NOW, stopReason: 'requested', durationMs: MINUTE, activeCpuMs: 0, ingressBytes: 0, egressBytes: 0, costMicros: 20_000, costIsWorstCase: false, reconciledAtMs: NOW });
    deps.spend = { read: async () => ({ caps: { dailyMicros: 1, monthlyMicros: 1 }, spend: { hourMicros: 0, dayMicros: 1, monthMicros: 1 }, standing: Standing.Full, paidDayMicros: 0 }) };
    const alerts: AlertKind[] = [];
    deps.ownerAlert = async (kind) => void alerts.push(kind);

    expect(await openSandbox(deps, input())).toEqual({ outcome: Outcome.Refused, why: Refusal.CloudFull });
    expect(alerts).toEqual([]);
    expect(provider.calls).toEqual([]);
  });
});
