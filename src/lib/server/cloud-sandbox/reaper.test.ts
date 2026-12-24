import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { IDLE_DELETE_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, REAP_GRACE_MS, SANDBOX_TIMEOUT_MS } from './limits';
import { reap, stopAll } from './reaper';
import { RunState } from './provider';
import { Outcome, activity, nameOf, openSandbox, statusOf, type Deps } from './service';
import { SandboxState } from './states';
import { CREDENTIAL_FILE } from './credential-delivery';
import { Standing } from '../spend/global-cap';
import { fakeProvider } from './testing/fake-provider';
import { memorySaved } from './autosave';
import { fakeGithub } from './testing/fake-github-write';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const MINUTE = 60_000;
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };

function setup(env: Record<string, string | undefined> = READY_ENV, projects: Record<string, unknown>[] = []) {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({ team_projects: projects }, { unique: UNIQUE }));
  const clock = { nowMs: NOW };
  const touched: string[] = [];
  const deps: Deps = {
    provider,
    store,
    env,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      fresh: async () => null, visitors: async () => 0,
      session: async (sid) => ({ sid, url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * 3_600_000, ended: false }),
      touch: async (sid) => void touched.push(sid),
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };

  return { deps, provider, store, clock, touched };
}

async function running(world: ReturnType<typeof setup>, project = PROJECT) {
  await openSandbox(world.deps, { userId: 'ada', orgId: ORG, project: { id: project, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
  world.provider.setStage(nameOf(ORG, project), 'ready');
  await statusOf(world.deps, { projectId: project });

  return nameOf(ORG, project);
}

const session = (over: Record<string, unknown> = {}) => ({ id: 'sess_1', startedAtMs: NOW, stoppedAtMs: NOW + 10 * MINUTE, durationMs: 10 * MINUTE, activeCpuMs: 30_000, ingressBytes: 1, egressBytes: 2, stopReason: 'timeout', ...over });

describe('the reaper', () => {
  it('closes a row the provider already stopped, and books its session from provider data', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session()]);

    const tally = await reap(world.deps);

    expect(tally.closed).toBe(1);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
    expect(await world.store.sessionsSince(ORG, NOW - 1)).toContainEqual(expect.objectContaining({ providerSessionId: 'sess_1', activeCpuMs: 30_000, costIsWorstCase: false }));
  });

  it('records the stop at the time the provider says, not at the tick that noticed it', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session({ stoppedAtMs: NOW + 10 * MINUTE })]);
    world.clock.nowMs = NOW + 50 * MINUTE;

    await reap(world.deps);

    expect((await world.store.byProject(PROJECT))!.stoppedAtMs).toBe(NOW + 10 * MINUTE);
  });

  it('records the stop at the tick when the provider gives no stop time', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.clock.nowMs = NOW + 50 * MINUTE;

    await reap(world.deps);

    expect((await world.store.byProject(PROJECT))!.stoppedAtMs).toBe(NOW + 50 * MINUTE);
  });

  it('books a session with unknown CPU at worst case', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session({ activeCpuMs: null })]);

    await reap(world.deps);

    const booked = (await world.store.sessionsSince(ORG, NOW - 1)).find((one) => one.providerSessionId === 'sess_1')!;
    expect(booked.costIsWorstCase).toBe(true);
    expect(booked.costMicros).toBeGreaterThan(Math.round((10 * MINUTE * 42_400) / 3_600_000));
  });

  it('books a session that has no duration up to the deadline, at worst case', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session({ durationMs: null, activeCpuMs: null })]);

    await reap(world.deps);

    expect((await world.store.sessionsSince(ORG, NOW - 1)).find((one) => one.providerSessionId === 'sess_1')!.costIsWorstCase).toBe(true);
  });

  it('stops a sandbox the provider still runs past its deadline and the grace', async () => {
    const world = setup();
    const name = await running(world);
    world.clock.nowMs = NOW + SANDBOX_TIMEOUT_MS + REAP_GRACE_MS + 1;

    const tally = await reap(world.deps);

    expect(tally.stopped).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('looks at the work of a machine before it stops that machine, in the same pass', async () => {
    const world = setup();
    await running(world);
    world.deps.saved = memorySaved();
    world.deps.github = async () => ({ ...fakeGithub(), baseEntries: async () => [] });
    world.clock.nowMs = NOW + SANDBOX_TIMEOUT_MS + REAP_GRACE_MS + 1;
    world.provider.calls.length = 0;

    await reap(world.deps);

    const looked = world.provider.calls.findIndex((call) => call.op === 'run' && JSON.stringify(call.args).includes('write-tree'));
    const stopped = world.provider.calls.findIndex((call) => call.op === 'stop');
    expect(looked).toBeGreaterThanOrEqual(0);
    expect(looked).toBeLessThan(stopped);
  });

  it('leaves a running sandbox inside its deadline alone and keeps its relay session fresh', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.calls.length = 0;
    world.clock.nowMs = NOW + MINUTE;

    await reap(world.deps);

    expect(world.provider.calls.filter((call) => call.op === 'stop' || call.op === 'remove')).toEqual([]);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Running);
    expect(world.touched).toContain('sid1');
  });

  it('leaves a tagged sandbox that no row knows alone while it is young, and untagged ones always', async () => {
    const world = setup();
    await world.provider.create({ name: 'fs-orphan', tags: { app: 'feega-sandbox', org: ORG, project: 'gone' }, timeoutMs: 1000, networkPolicy: 'deny-all' });
    await world.provider.create({ name: 'someone-elses', tags: {}, timeoutMs: 1000, networkPolicy: 'deny-all' });
    world.clock.nowMs = NOW + 10 * MINUTE;

    const tally = await reap(world.deps);

    expect(tally.orphans).toBe(0);
    expect(world.provider.boxes.get('fs-orphan')!.state).toBe(RunState.Running);
    expect(world.provider.boxes.get('someone-elses')!.state).toBe(RunState.Running);
  });

  it('does not take a stopped sandbox with a row for an orphan', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    await reap(world.deps);

    const tally = await reap(world.deps);

    expect(tally.orphans).toBe(0);
    expect(world.provider.boxes.has(name)).toBe(true);
  });

  it('deletes a sandbox idle for seven days, with its snapshots', async () => {
    const world = setup();
    const name = await running(world);
    world.provider.kill(name);
    await reap(world.deps);
    world.clock.nowMs = NOW + IDLE_DELETE_MS + MINUTE;

    const tally = await reap(world.deps);

    expect(tally.deleted).toBe(1);
    expect(world.provider.calls.some((call) => call.op === 'remove' && call.name === name)).toBe(true);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Deleted);
  });

  it('stops the running sandboxes of an org that went over its cap', async () => {
    const world = setup({ ...READY_ENV, SANDBOX_DAILY_CAP_USD: '0.01' });
    const name = await running(world);
    world.clock.nowMs = NOW + 2 * 3_600_000;
    world.provider.boxes.get(name)!.deadlineMs = NOW + 3 * 3_600_000;
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Running], SandboxState.Running, { deadlineAtMs: NOW + 3 * 3_600_000 });

    const tally = await reap(world.deps);

    expect(tally.capped).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('stops every running sandbox once the global cap is reached', async () => {
    const world = setup();
    const name = await running(world);
    world.deps.spend = { read: async () => ({ caps: { dailyMicros: 1, monthlyMicros: 1 }, spend: { hourMicros: 0, dayMicros: 1, monthMicros: 1 }, standing: Standing.Full, paidDayMicros: 0 }) };

    const tally = await reap(world.deps);

    expect(tally.capped).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('renews the credential of every running machine on each tick', async () => {
    const world = setup();
    const name = await running(world);
    world.deps.credential = async (row) => ({ token: `fmc_${row.id}`, expiresAtMs: NOW + 1_200_000 });
    world.provider.calls.length = 0;

    await reap(world.deps);

    expect(world.provider.calls.some((call) => call.op === 'write' && call.name === name && call.args === CREDENTIAL_FILE)).toBe(true);
  });

  it('fails a sandbox stuck installing for too long', async () => {
    const world = setup();
    await openSandbox(world.deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
    world.provider.boxes.get(nameOf(ORG, PROJECT))!.deadlineMs = NOW + 3 * 3_600_000;
    world.clock.nowMs = NOW + 20 * MINUTE;

    await reap(world.deps);

    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Failed);
    expect(world.provider.boxes.get(nameOf(ORG, PROJECT))!.state).toBe(RunState.Stopped);
  });
});

describe('reconciling the provider with the ledger', () => {
  const stray = async (world: ReturnType<typeof setup>, to: SandboxState) => {
    const name = await running(world);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [SandboxState.Running], to);

    return name;
  };

  it('stops a provider sandbox that still runs while its row says stopped', async () => {
    const world = setup();
    const name = await stray(world, SandboxState.Stopped);

    const tally = await reap(world.deps);

    expect(tally.strays).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect(await world.store.reconcilesSince(0)).toContainEqual(expect.objectContaining({ action: 'stop_stray', providerName: name }));
  });

  it('stops a provider sandbox that still runs while its row says failed or deleted', async () => {
    for (const state of [SandboxState.Failed, SandboxState.Deleted]) {
      const world = setup();
      const name = await stray(world, state);

      await reap(world.deps);

      expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    }
  });

  describe('a provider sandbox that no row knows', () => {
    const DAY = 24 * 60 * MINUTE;

    async function orphan(world: ReturnType<typeof setup>, tags: Record<string, string>, name = 'fs-orphan') {
      await world.provider.create({ name, tags: { app: 'feega-sandbox', ...tags }, timeoutMs: 1000, networkPolicy: 'deny-all' });
    }

    it('is stopped, not deleted, once it is fifteen minutes old, and recorded as an orphan', async () => {
      const world = setup();
      await orphan(world, { org: ORG, project: 'gone' });
      world.clock.nowMs = NOW + 20 * MINUTE;

      await reap(world.deps);

      expect(world.provider.boxes.get('fs-orphan')!.state).toBe(RunState.Stopped);
      expect(world.provider.calls.filter((call) => call.op === 'remove')).toEqual([]);
      expect(await world.store.reconcilesSince(0)).toContainEqual(expect.objectContaining({ action: 'stop_orphan', providerName: 'fs-orphan' }));
    });

    it('is never deleted before 24 hours', async () => {
      const world = setup();
      await orphan(world, { org: ORG, project: 'gone' });

      for (const at of [20 * MINUTE, 6 * 60 * MINUTE, DAY - MINUTE]) {
        world.clock.nowMs = NOW + at;
        await reap(world.deps);
      }

      expect(world.provider.boxes.get('fs-orphan')!.state).toBe(RunState.Stopped);
      expect(world.provider.calls.filter((call) => call.op === 'remove')).toEqual([]);
    });

    it('is deleted after 24 hours when no project of its org carries its name', async () => {
      const world = setup();
      await orphan(world, { org: ORG, project: 'gone' });
      world.clock.nowMs = NOW + 20 * MINUTE;
      await reap(world.deps);
      world.clock.nowMs = NOW + DAY + MINUTE;

      await reap(world.deps);

      expect(world.provider.boxes.has('fs-orphan')).toBe(false);
      expect(await world.store.reconcilesSince(0)).toContainEqual(expect.objectContaining({ action: 'remove_orphan', providerName: 'fs-orphan' }));
    });

    it('is never deleted while a project of its org matches its name, however old', async () => {
      const world = setup(READY_ENV, [{ id: PROJECT, org_id: ORG, name: 'shop' }]);
      await orphan(world, { org: ORG, project: PROJECT }, nameOf(ORG, PROJECT));
      world.clock.nowMs = NOW + 20 * MINUTE;
      await reap(world.deps);
      world.clock.nowMs = NOW + 10 * DAY;

      await reap(world.deps);

      expect(world.provider.boxes.get(nameOf(ORG, PROJECT))!.state).toBe(RunState.Stopped);
    });

    it('is never deleted while a project of its org matches the name a rebuild gives it, however old', async () => {
      const world = setup(READY_ENV, [{ id: PROJECT, org_id: ORG, name: 'shop' }]);
      await orphan(world, { org: ORG, project: PROJECT }, `${nameOf(ORG, PROJECT)}-b`);
      world.clock.nowMs = NOW + 20 * MINUTE;
      await reap(world.deps);
      world.clock.nowMs = NOW + 10 * DAY;

      await reap(world.deps);

      expect(world.provider.boxes.get(`${nameOf(ORG, PROJECT)}-b`)!.state).toBe(RunState.Stopped);
    });

    it('is never deleted when it does not say which org it belongs to', async () => {
      const world = setup();
      await orphan(world, {});
      world.clock.nowMs = NOW + 20 * MINUTE;
      await reap(world.deps);
      world.clock.nowMs = NOW + 10 * DAY;

      await reap(world.deps);

      expect(world.provider.boxes.has('fs-orphan')).toBe(true);
    });

    it('is never deleted when the projects of its org cannot be read', async () => {
      const world = setup();
      world.store.projectIdsOf = async () => {
        throw new Error('database down');
      };
      await orphan(world, { org: ORG, project: 'gone' });
      world.clock.nowMs = NOW + 20 * MINUTE;
      await reap(world.deps);
      world.clock.nowMs = NOW + 10 * DAY;

      await reap(world.deps);

      expect(world.provider.boxes.has('fs-orphan')).toBe(true);
    });
  });

  it('stops a sandbox past its maximum lifetime however far its deadline was pushed', async () => {
    const world = setup();
    const name = await running(world);
    world.clock.nowMs = NOW + MAX_SESSION_MS + MINUTE;
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.extend(row.id, { readMs: row.deadlineAtMs as number, nextMs: world.clock.nowMs + IDLE_WINDOW_MS, by: 'ada', atMs: world.clock.nowMs });

    const tally = await reap(world.deps);

    expect(tally.expired).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('stops a sandbox nobody touched for the idle window, whatever its deadline says', async () => {
    const world = setup();
    const name = await running(world);
    const row = (await world.store.byProject(PROJECT))!;
    const later = NOW + 3 * 3_600_000;
    world.provider.boxes.get(name)!.deadlineMs = later;
    await world.store.move(row.id, [SandboxState.Running], SandboxState.Running, { deadlineAtMs: later });
    world.clock.nowMs = NOW + IDLE_WINDOW_MS + REAP_GRACE_MS + MINUTE;

    const tally = await reap(world.deps);

    expect(tally.idle).toBe(1);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
  });

  it('keeps a sandbox whose user was active inside the idle window', async () => {
    const world = setup();
    const name = await running(world);
    world.clock.nowMs = NOW + 2 * MINUTE;
    await activity(world.deps, { projectId: PROJECT, userId: 'ada' });
    world.clock.nowMs = NOW + 8 * MINUTE;

    const tally = await reap(world.deps);

    expect(tally.idle + tally.stopped + tally.expired).toBe(0);
    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Running);
  });

  it('stops again a row stuck stopping while its sandbox still runs', async () => {
    const world = setup();
    const name = await stray(world, SandboxState.Stopping);

    await reap(world.deps);

    expect(world.provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Stopped);
  });

  it('keeps reaping the other rows when one of them fails', async () => {
    const world = setup();
    const first = await running(world);
    const second = await running(world, '55555555-5555-4555-8555-555555555555');
    world.provider.kill(second);
    const view = world.provider.view;
    world.provider.view = async (name) => (name === first ? Promise.reject(new Error('provider down')) : view(name));

    const tally = await reap(world.deps);

    expect(tally.errors).toBe(1);
    expect(tally.closed).toBe(1);
  });

  it('closes the share of a row whose sandbox the provider already stopped', async () => {
    const world = setup();
    const closed: string[] = [];
    world.deps.shares.close = async (sid) => void closed.push(sid);
    const name = await running(world);
    world.provider.kill(name);

    await reap(world.deps);

    expect(closed).toEqual(['sid1']);
  });
});

describe('stop all', () => {
  it('stops every tagged sandbox and closes every row, whatever the kill switch says', async () => {
    const world = setup();
    const first = await running(world);
    const second = await running(world, '55555555-5555-4555-8555-555555555555');

    const tally = await stopAll(world.deps);

    expect(tally.stopped).toBe(2);
    expect([first, second].map((name) => world.provider.boxes.get(name)!.state)).toEqual([RunState.Stopped, RunState.Stopped]);
    expect((await world.store.live()).length).toBe(0);
  });

  it('stops a tagged sandbox no row knows about too', async () => {
    const world = setup();
    await world.provider.create({ name: 'fs-orphan', tags: { app: 'feega-sandbox' }, timeoutMs: 1000, networkPolicy: 'deny-all' });

    await stopAll(world.deps);

    expect(world.provider.boxes.get('fs-orphan')!.state).toBe(RunState.Stopped);
  });

  it('does nothing about untagged sandboxes', async () => {
    const world = setup();
    await world.provider.create({ name: 'someone-elses', tags: {}, timeoutMs: 1000, networkPolicy: 'deny-all' });

    await stopAll(world.deps);

    expect(world.provider.boxes.get('someone-elses')!.state).toBe(RunState.Running);
    expect(Outcome.Busy).toBe('busy');
  });
});

describe('cleaning saved work from the reaper', () => {
  const cleaning = (calls: number[]) => ({ all: async () => (calls.push(1), []) }) as never;

  it('runs in the first minutes of the hour', async () => {
    const calls: number[] = [];
    const world = setup();
    world.deps.cleaning = cleaning(calls);
    await reap(world.deps);

    expect(calls).toHaveLength(1);
  });

  it('does not run the rest of the hour', async () => {
    const calls: number[] = [];
    const world = setup();
    world.clock.nowMs = NOW + 30 * MINUTE;
    world.deps.cleaning = cleaning(calls);
    await reap(world.deps);

    expect(calls).toEqual([]);
  });
});

describe('a session left open by a machine that no longer exists', () => {
  const HOURS = 60 * MINUTE;
  const ghostOf = async (world: ReturnType<typeof setup>, over: Record<string, unknown> = {}) => {
    const row = (await world.store.byProject(PROJECT))!;
    const ghost = { providerSessionId: 'ghost', sandboxId: row.id, orgId: ORG, projectId: PROJECT, startedAtMs: NOW - 6 * HOURS, stoppedAtMs: null, stopReason: null, durationMs: null, activeCpuMs: null, ingressBytes: null, egressBytes: null, costMicros: 0, costIsWorstCase: true, reconciledAtMs: null, ...over };
    await world.store.book(ghost);

    return ghost;
  };
  const stored = async (world: ReturnType<typeof setup>) => (await world.store.sessionsSince(ORG, 0)).find((one) => one.providerSessionId === 'ghost')!;

  it('closes it where the row stopped, never at the tick that noticed', async () => {
    const world = setup();
    const name = await running(world);
    await ghostOf(world);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [row.state], SandboxState.Failed, { failedStage: 'create', stoppedAtMs: NOW - 5 * HOURS });
    world.provider.boxes.delete(name);
    world.clock.nowMs = NOW + 2 * HOURS;

    await reap(world.deps);

    expect(await stored(world)).toMatchObject({ stoppedAtMs: NOW - 5 * HOURS, durationMs: HOURS });
  });

  it('closes it where the next boot of the row began when the row is running again', async () => {
    const world = setup();
    await running(world);
    await ghostOf(world, { startedAtMs: NOW - 2 * 60 * MINUTE });
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.patch(row.id, [row.state], { startedAtMs: NOW - 60 * MINUTE });

    await reap(world.deps);

    expect(await stored(world)).toMatchObject({ stoppedAtMs: NOW - 60 * MINUTE });
  });

  it('uses the end the provider reports when it knows it', async () => {
    const world = setup();
    const name = await running(world);
    await ghostOf(world);
    const row = (await world.store.byProject(PROJECT))!;
    await world.store.move(row.id, [row.state], SandboxState.Stopped, { stoppedAtMs: NOW });
    world.provider.kill(name);
    world.provider.sessionList.set(name, [session({ id: 'ghost', startedAtMs: NOW - 6 * HOURS, stoppedAtMs: NOW - 4 * HOURS, durationMs: 2 * HOURS })]);

    await reap(world.deps);

    expect(await stored(world)).toMatchObject({ stoppedAtMs: NOW - 4 * HOURS, durationMs: 2 * HOURS });
  });

  it('leaves alone the session of a machine that is running right now', async () => {
    const world = setup();
    const name = await running(world);
    const view = await world.provider.view(name);
    await ghostOf(world, { providerSessionId: view.sessionId, startedAtMs: NOW });

    await reap(world.deps);

    const open = (await world.store.sessionsSince(ORG, 0)).find((one) => one.providerSessionId === view.sessionId)!;
    expect(open.stoppedAtMs).toBeNull();
  });
});

describe('a tick that lands while a machine is being made', () => {
  it.each([RunState.Missing, RunState.Stopped])('leaves the row alone while the provider still says %s', async (seen) => {
    const world = setup();
    await openSandbox(world.deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
    world.provider.view = async (name) => ({ name, state: seen, sessionId: null, deadlineMs: null });
    world.clock.nowMs = NOW + MINUTE;

    expect((await reap(world.deps)).closed).toBe(0);
    expect((await world.store.byProject(PROJECT))!.state).toBe(SandboxState.Installing);
  });

  it('closes it once it is older than a boot that stalled', async () => {
    const world = setup();
    await openSandbox(world.deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
    world.provider.kill(nameOf(ORG, PROJECT));
    world.clock.nowMs = NOW + 2 * MINUTE;

    expect((await reap(world.deps)).closed).toBe(1);
  });
});
