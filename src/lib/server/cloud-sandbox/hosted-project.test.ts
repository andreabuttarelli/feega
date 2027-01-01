import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { EnvProblem, EnvProblemKind } from '../cloud-env/problem';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { Denial } from './abuse';
import { memorySaved, emptySaved } from './autosave';
import { wakeProbe, unpackPrivate } from './bootstrap';
import { memoryCopies } from './copy';
import { takeDisk } from './disk-take';
import { STUCK_MS } from './limits';
import { sandboxStore, type SandboxRow } from './ledger-db';
import { privateOf, setAside } from './machine-private';
import { type MachineProjectPatch, type MachineProjectRow, type MachineProjects } from './machine-projects';
import { LEGACY_PLACE, placeOf, pathsOf, type Place } from './places';
import { ReconcileAction } from './reconcile';
import { Outcome, Refusal, StopCause, StopResult, openSandbox, type Deps, type OpenInput } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { Fetched, realBox } from './testing/real-box';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';
import {
  activityHosted,
  canHost,
  clearHosted,
  diskStateProbe,
  isHosted,
  oneMachineOn,
  openHosted,
  statusHosted,
  stopHostScript,
  stopHosted,
  type HostedDeps
} from './hosted-project';

const NOW = Date.UTC(2027, 0, 1, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PERSONAL = '22222222-2222-4222-8222-222222222222';
const PROJ_A = '33333333-3333-4333-8333-333333333333';
const PROJ_B = '44444444-4444-4444-8444-444444444444';
const PROJ_C = '55555555-5555-4555-8555-555555555555';
const PROJ_D = '66666666-6666-4666-8666-666666666666';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const FIRST_HOSTED_PORT = 4702;

const READY_ENV = {
  SANDBOX_ORG_IDS: ORG,
  VERCEL_SANDBOX_TOKEN: 't',
  VERCEL_SANDBOX_TEAM_ID: 'team',
  VERCEL_SANDBOX_PROJECT_ID: 'prj',
  CLOUD_ONE_MACHINE: '1'
};

function memoryProjects(clock: { nowMs: number } = { nowMs: NOW }): MachineProjects {
  const rows: MachineProjectRow[] = [];
  let seq = 0;

  const find = async (sandboxId: string, projectId: string): Promise<MachineProjectRow | null> => {
    const found = rows.find((row) => row.sandboxId === sandboxId && row.projectId === projectId);

    return found ? { ...found } : null;
  };

  const list = async (sandboxId: string): Promise<MachineProjectRow[]> =>
    rows.filter((row) => row.sandboxId === sandboxId).sort((a, b) => a.port - b.port).map((row) => ({ ...row }));

  const claim = async (sandboxId: string, projectId: string, orgId: string, userId: string): Promise<MachineProjectRow | null> => {
    const existing = rows.find((row) => row.sandboxId === sandboxId && row.projectId === projectId);
    if (existing) {
      return { ...existing };
    }

    const used = new Set(rows.filter((row) => row.sandboxId === sandboxId).map((row) => row.port));
    let port: number | null = null;
    for (let candidate = FIRST_HOSTED_PORT; candidate <= 4799; candidate += 1) {
      if (!used.has(candidate)) {
        port = candidate;
        break;
      }
    }
    if (port === null) {
      return null;
    }

    seq += 1;
    const row: MachineProjectRow = {
      id: `mp-${seq}`,
      sandboxId,
      projectId,
      orgId,
      state: SandboxState.Creating,
      failedStage: null,
      baseSha: null, headSha: null,
      appDir: null,
      shareSessionId: null,
      port,
      createdBy: userId,
      createdAtMs: clock.nowMs,
      startedAtMs: null,
      stoppedAtMs: null,
      lastActivityAtMs: null
    };
    rows.push(row);

    return { ...row };
  };

  const move = async (id: string, fromState: SandboxState, patch: MachineProjectPatch): Promise<MachineProjectRow | null> => {
    const row = rows.find((item) => item.id === id && item.state === fromState);
    if (!row) {
      return null;
    }

    Object.assign(row, patch);

    return { ...row };
  };

  const byProject = async (projectId: string): Promise<MachineProjectRow[]> =>
    rows.filter((row) => row.projectId === projectId).map((row) => ({ ...row }));

  const sharesOf = async (projectId: string): Promise<string[]> => rows.filter((row) => row.projectId === projectId).flatMap((row) => row.shareSessionId ?? []);

  return { find, list, byProject, sharesOf, claim, move };
}

function inputFor(id: string, name: string, over: Partial<OpenInput> = {}): OpenInput {
  return {
    userId: 'ada',
    orgId: ORG,
    project: { id, name, repo: `acme/${name}` },
    sha: 'abc1234',
    githubToken: 'ghs_1',
    account: TRUSTED_ACCOUNT,
    allowance: ROOMY_ALLOWANCE,
    ...over
  };
}

type SetupOptions = {
  alone?: boolean;
  saveOk?: (projectId: string) => boolean;
  projectEnv?: (projectId: string) => Promise<Record<string, string>>;
};

function setup(env: Record<string, string | undefined> = READY_ENV, options: SetupOptions = {}) {
  const provider = fakeProvider(NOW);
  const db = fakeDb({}, { unique: UNIQUE });
  const store = sandboxStore(db);
  const clock = { nowMs: NOW };
  const machineProjects = memoryProjects(clock);
  const saved = memorySaved();
  const copies = memoryCopies();
  const touched: string[] = [];
  const closed: string[] = [];
  const endedSids = new Set<string>();
  const expiredSids = new Set<string>();
  const closedSids = new Set<string>();
  const started: { projectId: string; projectName: string; sid: string }[] = [];
  const savedCalls: { row: SandboxRow; projectId: string; place: Place }[] = [];

  const deps: HostedDeps = {
    provider,
    store,
    saved,
    copies,
    env,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    projectEnv: options.projectEnv ?? (async () => ({})),
    region: 'fra1',
    machineProjects,
    alone: async () => options.alone ?? true,
    personalSpace: async () => PERSONAL,
    savePlace: async (row, projectId, place) => {
      savedCalls.push({ row, projectId, place });

      return options.saveOk ? options.saveOk(projectId) : true;
    },
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async (sid) => ({
        sid,
        url: `https://${sid}.feega.cloud`,
        expiresAtMs: expiredSids.has(sid) ? clock.nowMs - 1_000 : clock.nowMs + 3_600_000,
        ended: endedSids.has(sid)
      }),
      closed: async (sid) => closedSids.has(sid),
      start: async (request) => {
        const sid = `sid${started.length + 1}`;
        started.push({ projectId: request.projectId, projectName: request.projectName, sid });

        return { sid, url: `https://${sid}.feega.cloud`, expiresAtMs: clock.nowMs + 3_600_000, ended: false };
      },
      touch: async (sid) => void touched.push(sid),
      close: async (sid) => {
        closed.push(sid);
        endedSids.add(sid);
      },
      hostToken: async ({ sid, expMs }) => `host-${sid}-${expMs}`
    }
  };

  const makePersonalRunning = async () => {
    const machine = (await store.byProject(PERSONAL))!;
    provider.setStage(machine.providerName, 'ready');
    await store.move(machine.id, [SandboxState.Creating, SandboxState.Installing, SandboxState.Starting], SandboxState.Running, { startedAtMs: clock.nowMs, shareSessionId: 'sid-personal' });

    return (await store.byProject(PERSONAL))!;
  };

  const answerDisk = (place: Place, state: 'complete' | 'empty' | 'incomplete') => {
    provider.answer(diskStateProbe(place), { exitCode: 0, stdout: `${state}\n`, stderr: '' });
  };

  provider.answer('tar czf', { exitCode: 0, stdout: '0\n', stderr: '' });
  provider.answer('|| echo cleared', { exitCode: 0, stdout: 'cleared\n', stderr: '' });
  provider.answer('chat-images', { exitCode: 0, stdout: '0\n', stderr: '' });

  return {
    deps,
    provider,
    store,
    saved,
    copies,
    machineProjects,
    clock,
    touched,
    closed,
    endedSids,
    expiredSids,
    closedSids,
    started,
    savedCalls,
    makePersonalRunning,
    answerDisk
  };
}

describe('hosted projects on the personal machine', () => {
  it('takes today path when CLOUD_ONE_MACHINE is off', async () => {
    const { deps, provider, store } = setup({ ...READY_ENV, CLOUD_ONE_MACHINE: undefined });

    expect(oneMachineOn(deps.env)).toBe(false);
    expect(await isHosted({ env: deps.env, store, projectId: PROJ_A, orgId: ORG, alone: deps.alone })).toBe(false);

    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop'));

    expect(opened.outcome).toBe(Outcome.Started);
    expect(await store.byProject(PROJ_A)).not.toBeNull();
    expect(await store.byProject(PERSONAL)).toBeNull();
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);
  });

  it('keeps an existing dedicated machine for a project', async () => {
    const { deps, store } = setup();
    await store.insert(
      { orgId: ORG, projectId: PROJ_A, providerName: 'fs-existing', region: 'fra1', repo: 'acme/shop', shareSessionId: 'sid-old', hostVersion: 'feega@0.5.9', createdBy: 'ada', baseSha: 'abc1234' },
      NOW
    );

    expect(await isHosted({ env: deps.env, store, projectId: PROJ_A, orgId: ORG, alone: deps.alone })).toBe(false);
  });

  it('takes today path for a colleague or team of two', async () => {
    const { deps, store } = setup(READY_ENV, { alone: false });

    expect(await isHosted({ env: deps.env, store, projectId: PROJ_A, orgId: ORG, alone: deps.alone })).toBe(false);

    deps.alone = async () => false;
    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop'));

    expect(opened.outcome).toBe(Outcome.Started);
    expect(await store.byProject(PROJ_A)).not.toBeNull();
    expect(await store.byProject(PERSONAL)).toBeNull();
  });

  it('gives two projects two folders, two ports, two shares and creates one machine', async () => {
    const { deps, provider, store, machineProjects, started, makePersonalRunning, answerDisk } = setup();

    const first = await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const second = await openHosted(deps, inputFor(PROJ_B, 'blog'));

    expect(first.outcome).toBe(Outcome.Started);
    expect(second.outcome).toBe(Outcome.Started);
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);

    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const rowB = (await machineProjects.find(machine.id, PROJ_B))!;
    expect(rowA.port).not.toBe(rowB.port);
    answerDisk(placeOf(PROJ_A, rowA.port), 'empty');
    answerDisk(placeOf(PROJ_B, rowB.port), 'empty');

    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });
    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_B, name: 'blog', repo: 'acme/blog' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    const projShares = started.filter((entry) => entry.projectId === PROJ_A || entry.projectId === PROJ_B);
    expect(projShares).toHaveLength(2);

    const runs = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
    expect(runs.some((cmd) => cmd.includes(placeOf(PROJ_A, rowA.port).root))).toBe(true);
    expect(runs.some((cmd) => cmd.includes(placeOf(PROJ_B, rowB.port).root))).toBe(true);
    expect(await store.byProject(PROJ_A)).toBeNull();
    expect(await store.byProject(PROJ_B)).toBeNull();
  });

  it('gives a project in a personal space the privacy and accounts of that space, not its no project mode', async () => {
    const { deps, provider, makePersonalRunning, answerDisk, machineProjects } = setup();
    const asked: string[] = [];
    const spaces: (string | undefined)[] = [];
    const start = deps.shares.start;
    deps.ownPlans = async (_org, projectId) => (asked.push(projectId), 'claude');
    deps.shares.start = async (request, nowMs) => (spaces.push(request.spaceId), { ...(await start(request, nowMs)), own: true });

    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    answerDisk(placeOf(PROJ_A, (await machineProjects.find(machine.id, PROJ_A))!.port), 'empty');
    asked.length = 0;
    spaces.length = 0;
    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    const env = provider.calls.map((call) => (call.args as { env?: Record<string, string> } | undefined)?.env).filter((one) => one?.FEEGA_CLOUD_PROJECT === PROJ_A).at(-1)!;
    expect(asked).toEqual([PERSONAL]);
    expect(spaces).toEqual([PERSONAL]);
    expect(env.FEEGA_OWN_PLANS).toBe('claude');
    expect(env.FEEGA_FREE_SPACE).toBeUndefined();
  });

  it('starts a project only once when two status calls race', async () => {
    const { deps, machineProjects, started, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    answerDisk(placeOf(PROJ_A, rowA.port), 'empty');
    const moveSpy = vi.spyOn(machineProjects, 'move');

    await Promise.all([
      statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' }),
      statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' })
    ]);

    expect(moveSpy).toHaveBeenCalled();
    expect(started.filter((entry) => entry.projectId === PROJ_A)).toHaveLength(1);
  });

  it('does not fail the machine or another project when one project fails', async () => {
    const { deps, provider, store, machineProjects, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    await openHosted(deps, inputFor(PROJ_B, 'blog'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const rowB = (await machineProjects.find(machine.id, PROJ_B))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    const placeB = placeOf(PROJ_B, rowB.port);
    answerDisk(placeA, 'empty');
    answerDisk(placeB, 'empty');

    provider.answer(pathsOf(placeA).stage, { exitCode: 0, stdout: 'failed:start:boom\n', stderr: '' });
    provider.answer(pathsOf(placeB).stage, { exitCode: 0, stdout: 'ready\n', stderr: '' });

    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });
    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_B, name: 'blog', repo: 'acme/blog' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    const statusA = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });
    const statusB = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_B, name: 'blog', repo: 'acme/blog' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(statusA.state).toBe(SandboxState.Failed);
    expect(statusB.state).toBe(SandboxState.Running);
    expect((await store.byProject(PERSONAL))?.state).toBe(SandboxState.Running);
  });

  it('restarts the host when the machine woke up after sleep and wipes stale stage', async () => {
    const { deps, provider, store, machineProjects, clock, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    answerDisk(placeA, 'complete');

    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });

    const status = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    const restarts = provider.calls.filter((call) => call.op === 'run' && JSON.stringify(call.args).includes(pathsOf(placeA).pid) && JSON.stringify(call.args).includes('--port'));
    expect(status.state).toBe(SandboxState.Starting);
    expect(restarts.length).toBeGreaterThan(0);
    expect(JSON.stringify(restarts[0].args)).toContain(pathsOf(placeA).stage);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Starting);
  });

  it('claims wake only once when two status calls race after sleep', async () => {
    const { deps, provider, store, machineProjects, clock, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    answerDisk(placeA, 'complete');

    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });

    await Promise.all([
      statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' }),
      statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' })
    ]);

    const restarts = provider.calls.filter((call) => call.op === 'run' && JSON.stringify(call.args).includes(pathsOf(placeA).pid) && JSON.stringify(call.args).includes('--port'));
    expect(restarts).toHaveLength(1);
  });

  it('uses the plan allowance to stop the least recently used running project and refuses if unsaved', async () => {
    const plan20 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 2, peopleAtOnce: 3 };
    const { deps, machineProjects, clock, savedCalls, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'a', { allowance: plan20 }));
    const machine = await makePersonalRunning();
    clock.nowMs = NOW + 1_000;
    await openHosted(deps, inputFor(PROJ_B, 'b', { allowance: plan20 }));

    for (const pid of [PROJ_A, PROJ_B]) {
      const row = (await machineProjects.find(machine.id, pid))!;
      await machineProjects.move(row.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: clock.nowMs, shareSessionId: `sid-${pid}` });
    }

    await activityHosted(deps, { personalId: PERSONAL, projectId: PROJ_B, userId: 'ada' });
    clock.nowMs = NOW + 5_000;

    const third = await openHosted(deps, inputFor(PROJ_C, 'c', { allowance: plan20 }));

    expect(third.outcome).toBe(Outcome.Started);
    expect(savedCalls.some((call) => call.projectId === PROJ_A)).toBe(true);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Stopped);

    const blocked = setup(READY_ENV, { saveOk: () => false });
    await openHosted(blocked.deps, inputFor(PROJ_A, 'a', { allowance: plan20 }));
    const blockedMachine = await blocked.makePersonalRunning();
    await openHosted(blocked.deps, inputFor(PROJ_B, 'b', { allowance: plan20 }));
    for (const pid of [PROJ_A, PROJ_B]) {
      const row = (await blocked.machineProjects.find(blockedMachine.id, pid))!;
      await blocked.machineProjects.move(row.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: `sid-${pid}` });
    }

    const refused = await openHosted(blocked.deps, inputFor(PROJ_C, 'c', { allowance: plan20 }));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges });
  });

  it('allows four hosted projects on the 100 plan and subtracts live dedicated machines', async () => {
    const plan100 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 4, peopleAtOnce: 10 };
    const { deps, store, machineProjects, makePersonalRunning } = setup();
    deps.personalIds = async (ids) => new Set(ids.filter((id) => id === PERSONAL));

    await openHosted(deps, inputFor(PROJ_A, 'a', { allowance: plan100 }));
    const machine = await makePersonalRunning();
    await openHosted(deps, inputFor(PROJ_B, 'b', { allowance: plan100 }));
    await openHosted(deps, inputFor(PROJ_C, 'c', { allowance: plan100 }));
    const fourth = await openHosted(deps, inputFor(PROJ_D, 'd', { allowance: plan100 }));

    expect(fourth.outcome).toBe(Outcome.Started);
    const activeCount = (await machineProjects.list(machine.id)).filter((row) => row.state === SandboxState.Creating).length;
    expect(activeCount).toBe(4);

    const plan20 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 2, peopleAtOnce: 3 };
    const withDedicated = setup();
    withDedicated.deps.personalIds = async (ids) => new Set(ids.filter((id) => id === PERSONAL));
    await openHosted(withDedicated.deps, inputFor(PROJ_A, 'a', { allowance: plan20 }));
    const dMachine = await withDedicated.makePersonalRunning();
    const rowA = (await withDedicated.machineProjects.find(dMachine.id, PROJ_A))!;
    await withDedicated.machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    await withDedicated.store.insert({ orgId: ORG, projectId: PROJ_D, providerName: 'fs-ded', region: 'fra1', repo: 'acme/d', shareSessionId: null, hostVersion: 'feega@0.5.9', createdBy: 'ada', baseSha: 'abc' }, NOW);

    const second = await openHosted(withDedicated.deps, inputFor(PROJ_B, 'b', { allowance: plan20 }));

    expect(second.outcome).toBe(Outcome.Started);
    expect((await withDedicated.machineProjects.find(dMachine.id, PROJ_A))?.state).toBe(SandboxState.Stopped);
    expect(await withDedicated.store.byProject(PROJ_D)).not.toBeNull();
  });

  it('keeps at most the plan limit when two opens race', async () => {
    const plan50 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 3, peopleAtOnce: 5 };
    const { deps, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'a', { allowance: plan50 }));
    const machine = await makePersonalRunning();
    await openHosted(deps, inputFor(PROJ_B, 'b', { allowance: plan50 }));

    const [third, fourth] = await Promise.all([
      openHosted(deps, inputFor(PROJ_C, 'c', { allowance: plan50 })),
      openHosted(deps, inputFor(PROJ_D, 'd', { allowance: plan50 }))
    ]);

    const all = await machineProjects.list(machine.id);
    const active = all.filter((row) => row.state !== SandboxState.Stopped && row.state !== SandboxState.Failed && row.state !== SandboxState.Deleted);
    expect(active.length).toBeLessThanOrEqual(3);
    expect([third.outcome, fourth.outcome].filter((outcome) => outcome === Outcome.Started)).toHaveLength(1);
    expect([third.outcome, fourth.outcome].filter((outcome) => outcome === Outcome.Refused)).toHaveLength(1);
  });

  it('refuses to stop when save says not saved and allows confirmed discard', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup(READY_ENV, { saveOk: () => false });
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;

    const result = await stopHosted(deps, machine, rowA);

    expect(result).toBe(StopResult.Unsaved);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Creating);
    expect(provider.calls.filter((call) => call.op === 'stop')).toHaveLength(0);

    const discarded = await stopHosted(deps, machine, rowA, StopCause.Confirmed);

    expect(discarded).toBe(StopResult.Stopped);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Stopped);
  });

  it('moves to Failed instead of staying Stopping when stop fails', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    const running = (await machineProjects.find(machine.id, PROJ_A))!;

    provider.answer(stopHostScript(placeA), { exitCode: 1, stdout: '', stderr: 'boom' });
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      if ((cmd.args ?? []).join(' ').includes('feega.pid')) {
        throw new Error('ssh down');
      }

      return origRun(name, cmd);
    };

    const result = await stopHosted(deps, machine, running);

    expect(result).toBe(StopResult.Unverified);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Failed);
  });

  it('reopens with hostRestart and never bootstrapScript when disk files are complete', async () => {
    const { deps, provider, machineProjects, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    answerDisk(placeA, 'complete');

    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    const runs = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
    expect(runs.some((cmd) => cmd.includes('--port') && cmd.includes(pathsOf(placeA).pid))).toBe(true);
    expect(runs.some((cmd) => cmd.includes('tar xzf') && cmd.includes(pathsOf(placeA).repoArchive))).toBe(false);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Starting);
  });

  it('restores saved copy through startingFrom when disk folder is empty', async () => {
    const { deps, provider, saved, copies, machineProjects, makePersonalRunning, answerDisk } = setup();
    const copyPath = `${ORG}/${PROJ_A}/copy.tgz`;
    await copies.put(copyPath, new Uint8Array([1, 2, 3]));
    await saved.put(PROJ_A, {
      ...emptySaved(ORG, 'abc1234', NOW),
      copy: { path: copyPath, expiresAtMs: NOW + 86_400_000 }
    });

    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    answerDisk(placeA, 'empty');

    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    const runs = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
    const boot = runs.find((cmd) => cmd.includes(pathsOf(placeA).repoArchive)) ?? '';
    expect(boot).toContain(pathsOf(placeA).restoreDir);
    expect(boot).toContain(`rm -f ${pathsOf(placeA).stage} ${pathsOf(placeA).log} ${pathsOf(placeA).pid} ${pathsOf(placeA).marks}`);
  });

  it('leaves project in Creating when disk cannot be read', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    provider.answer(diskStateProbe(placeA), { exitCode: 1, stdout: '', stderr: 'io error' });

    const status = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(status.state).toBe(SandboxState.Creating);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Creating);
  });

  it('starts again from the source when the first opening stopped halfway', async () => {
    const { deps, provider, machineProjects, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    answerDisk(placeA, 'incomplete');

    const status = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(status.state).toBe(SandboxState.Installing);
    const runs = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
    const cleared = runs.findIndex((cmd) => cmd.includes('echo cleared') && cmd.includes(placeA.root));
    const unpacked = runs.findIndex((cmd) => cmd.includes('tar xzf') && cmd.includes(placeA.root));
    expect(cleared).toBeGreaterThan(-1);
    expect(unpacked).toBeGreaterThan(cleared);
  });

  it('keeps the commit its files came from when the project moved on', async () => {
    const { deps, machineProjects, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const first = (await machineProjects.find(machine.id, PROJ_A))!;
    answerDisk(placeOf(PROJ_A, first.port), 'complete');
    await machineProjects.move(first.id, SandboxState.Creating, { state: SandboxState.Stopped });

    await openHosted(deps, { ...inputFor(PROJ_A, 'shop'), sha: 'def5678' });
    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: null });

    expect(await machineProjects.find(machine.id, PROJ_A)).toMatchObject({ baseSha: 'abc1234', headSha: 'def5678', state: SandboxState.Starting });
  });

  it('fetches the newest commit when the folder is empty', async () => {
    const { deps, machineProjects, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const first = (await machineProjects.find(machine.id, PROJ_A))!;
    answerDisk(placeOf(PROJ_A, first.port), 'empty');
    await machineProjects.move(first.id, SandboxState.Creating, { state: SandboxState.Stopped });

    await openHosted(deps, { ...inputFor(PROJ_A, 'shop'), sha: 'def5678' });
    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: null });

    expect(await machineProjects.find(machine.id, PROJ_A)).toMatchObject({ baseSha: 'def5678', state: SandboxState.Installing });
  });

  it('does not say stopped when the program is still running', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const row = (await machineProjects.find(machine.id, PROJ_A))!;
    provider.answer(stopHostScript(placeOf(PROJ_A, row.port)), { exitCode: 1, stdout: '', stderr: '' });

    expect(await stopHosted(deps, machine, row, StopCause.Confirmed)).toBe(StopResult.Unverified);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Failed);
  });

  it('reports machine state when machine is stopped, stopping, or deleted', async () => {
    const { deps, store, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });

    await store.move(machine.id, [SandboxState.Running], SandboxState.Stopped, { stoppedAtMs: NOW });
    const stopped = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });
    expect(stopped.state).toBe(SandboxState.Stopped);
    expect(stopped.readiness).toBeNull();

    await store.move(machine.id, [SandboxState.Stopped], SandboxState.Stopping, {});
    const stopping = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });
    expect(stopping.state).toBe(SandboxState.Stopping);
  });

  it('renews ended or expired shares in openHosted and statusHosted', async () => {
    const { deps, machineProjects, expiredSids, endedSids, closed, started, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    answerDisk(placeOf(PROJ_A, rowA.port), 'complete');
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-old' });

    expiredSids.add('sid-old');
    const reopened = await openHosted(deps, inputFor(PROJ_A, 'shop'));
    expect(reopened.outcome).toBe(Outcome.Started);
    expect(reopened).not.toMatchObject({ sid: 'sid-old' });
    expect(closed).toContain('sid-old');

    const latest = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(latest.id, SandboxState.Starting, { state: SandboxState.Running, startedAtMs: NOW });
    endedSids.add(latest.shareSessionId!);
    const countBefore = started.length;
    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });
    expect(started.length).toBe(countBefore + 1);
  });

  it('stops the run and closes the share when advanceHosted times out', async () => {
    const { deps, provider, machineProjects, clock, closed, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Installing, startedAtMs: NOW, shareSessionId: 'sid-timeout' });
    provider.answer(pathsOf(placeA).stage, { exitCode: 0, stdout: 'installing\n', stderr: '' });

    clock.nowMs = NOW + STUCK_MS + 1_000;
    const status = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(status.state).toBe(SandboxState.Failed);
    expect(closed).toContain('sid-timeout');
  });

  it('returns saved summary and redacts secrets in statusHosted', async () => {
    const secret = 'super-secret-value-123';
    const { deps, provider, saved, machineProjects, makePersonalRunning } = setup(READY_ENV, {
      projectEnv: async () => ({ API_KEY: secret })
    });
    await saved.put(PROJ_A, { ...emptySaved(ORG, 'abc1234', NOW), autosave: { ...emptySaved(ORG, 'abc1234', NOW).autosave, savedAtMs: NOW } });
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    provider.answer(pathsOf(placeA).log, { exitCode: 0, stdout: `down:failed with ${secret}\n`, stderr: '' });

    const status = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(status.saved).not.toBeNull();
    expect(status.saved?.savedAtMs).toBe(NOW);
    expect(status.app?.reason ?? '').not.toContain(secret);
  });

  it('refuses target project before opening or claiming when sha is missing or env unreadable', async () => {
    const { deps, provider, store } = setup();
    const noSha = await openHosted(deps, inputFor(PROJ_A, 'shop', { sha: null }));
    expect(noSha).toMatchObject({ outcome: Outcome.Refused, why: Refusal.NoCommit });
    expect(await store.byProject(PERSONAL)).toBeNull();
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(0);

    const badEnv = setup(READY_ENV, {
      projectEnv: async () => {
        throw new EnvProblem(EnvProblemKind.Unreadable, 'API_KEY');
      }
    });
    const refusedEnv = await openHosted(badEnv.deps, inputFor(PROJ_A, 'shop'));
    expect(refusedEnv).toMatchObject({ outcome: Outcome.Refused, why: Refusal.EnvUnreadable });
    expect(await badEnv.store.byProject(PERSONAL)).toBeNull();
  });

  const statusInput = { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' };

  const runningShop = async (state: SandboxState = SandboxState.Running) => {
    const all = setup();
    await openHosted(all.deps, inputFor(PROJ_A, 'shop'));
    const machine = await all.makePersonalRunning();
    const row = (await all.machineProjects.find(machine.id, PROJ_A))!;
    const place = placeOf(PROJ_A, row.port);
    all.answerDisk(place, 'complete');
    await all.machineProjects.move(row.id, SandboxState.Creating, { state, startedAtMs: NOW, shareSessionId: 'sid-a' });
    const shop = async () => (await all.machineProjects.find(machine.id, PROJ_A))!;
    const starts = () => all.provider.calls.filter((call) => call.op === 'run' && JSON.stringify(call.args).includes(pathsOf(place).pid) && JSON.stringify(call.args).includes('--port'));

    return { ...all, machine, row, place, shop, starts };
  };

  it('does not start again a project stopped while it was coming up', async () => {
    for (const disk of ['complete', 'empty'] as const) {
      const { deps, machineProjects, provider, row, place, shop, answerDisk, expiredSids, closed } = await runningShop();
      answerDisk(place, disk);
      expiredSids.add('sid-a');
      const start = deps.shares.start;
      deps.shares.start = async (...args) => {
        await machineProjects.move(row.id, SandboxState.Starting, { state: SandboxState.Stopped });

        return start(...args);
      };
      const before = provider.calls.length;

      await statusHosted(deps, statusInput);

      const after = provider.calls.slice(before).filter((call) => call.op === 'run' && JSON.stringify(call.args).includes('--port'));
      expect((await shop()).state).toBe(SandboxState.Stopped);
      expect(after).toHaveLength(0);
      expect(closed.sort()).toEqual(['sid-a', expect.stringMatching(/^sid\d+$/)]);
    }
  });

  it('does not time out a project restarted on a machine that has been on for long', async () => {
    const { deps, clock, expiredSids, shop, provider, place } = await runningShop();
    provider.answer(wakeProbe(place), { exitCode: 0, stdout: 'starting\n', stderr: '' });
    clock.nowMs = NOW + 2 * STUCK_MS;
    expiredSids.add('sid-a');

    await statusHosted(deps, statusInput);
    await statusHosted(deps, statusInput);

    expect((await shop()).state).toBe(SandboxState.Starting);
  });

  it('ends a stop that was interrupted, even when the keys cannot be read', async () => {
    const { deps, machineProjects, clock, row, shop, place, provider } = await runningShop();
    await machineProjects.move(row.id, SandboxState.Running, { state: SandboxState.Stopping, stoppedAtMs: NOW });

    await statusHosted(deps, statusInput);
    expect((await shop()).state).toBe(SandboxState.Stopping);

    clock.nowMs = NOW + STUCK_MS;
    await statusHosted(deps, statusInput);
    expect((await shop()).state).toBe(SandboxState.Stopped);

    await machineProjects.move(row.id, SandboxState.Stopped, { state: SandboxState.Running });
    provider.answer(stopHostScript(place), { exitCode: 1, stdout: '', stderr: '' });
    deps.projectEnv = async () => Promise.reject(new Error('unreadable'));
    expect(await stopHosted(deps, (await deps.store.byProject(PERSONAL))!, await shop())).toBe(StopResult.Unverified);
    expect((await shop()).state).toBe(SandboxState.Failed);
  });

  it('remembers the newest commit asked for when it reopens a running project', async () => {
    const { deps, expiredSids, shop } = await runningShop();
    expiredSids.add('sid-a');

    await openHosted(deps, inputFor(PROJ_A, 'shop', { sha: 'def5678' }));

    expect((await shop()).headSha).toBe('def5678');
    expect((await shop()).baseSha).toBe('abc1234');
  });

  it('brings a project up again when the machine restarted while it was starting', async () => {
    for (const state of [SandboxState.Installing, SandboxState.Starting]) {
      const { deps, store, machine, clock, starts } = await runningShop(state);
      clock.nowMs = NOW + 60_000;
      await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });

      await Promise.all([statusHosted(deps, statusInput), statusHosted(deps, statusInput)]);

      expect(starts()).toHaveLength(1);
    }
  });

  it('never says running from what the last run left while it is being brought up again', async () => {
    const { deps, store, machine, clock, provider, place, shop } = await runningShop(SandboxState.Starting);
    provider.answer(wakeProbe(place), { exitCode: 0, stdout: 'ready\n', stderr: '' });
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });
    const run = provider.run.bind(provider);
    const seen: unknown[] = [];
    provider.run = async (name, command) => {
      if ((command.args ?? []).includes(diskStateProbe(place)) && seen.length === 0) {
        seen.push(null);
        seen[0] = (await statusHosted(deps, statusInput)).state;
      }

      return run(name, command);
    };

    await statusHosted(deps, statusInput);

    expect(seen[0]).not.toBe(SandboxState.Running);
    expect((await shop()).state).toBe(SandboxState.Starting);
  });

  it('fails a project whose folder stays unreadable instead of starting for ever', async () => {
    const { deps, store, machine, clock, provider, place, shop } = await runningShop(SandboxState.Starting);
    const run = provider.run.bind(provider);
    provider.run = async (name, command) => ((command.args ?? []).includes(diskStateProbe(place)) ? { exitCode: 1, stdout: '', stderr: '' } : run(name, command));
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });

    await statusHosted(deps, statusInput);
    expect((await shop()).state).toBe(SandboxState.Starting);

    clock.nowMs += STUCK_MS + 1;
    await statusHosted(deps, statusInput);
    expect((await shop()).state).toBe(SandboxState.Failed);
  });

  it('closes the old share when bringing a project up again fails', async () => {
    const { deps, store, machine, clock, provider, place, answerDisk, closed } = await runningShop(SandboxState.Starting);
    answerDisk(place, 'empty');
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });
    const run = provider.run.bind(provider);
    provider.run = async (name, command) => ((command.args ?? []).includes(diskStateProbe(place)) ? run(name, command) : Promise.reject(new Error('gone')));

    await statusHosted(deps, statusInput).catch(() => null);

    expect(closed).toContain('sid-a');
  });

  it('says failed, not starting, when the keys cannot be read on the way up', async () => {
    const { deps, store, machine, clock, shop } = await runningShop(SandboxState.Starting);
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });
    deps.projectEnv = async () => Promise.reject(new Error('unreadable'));

    await statusHosted(deps, statusInput).catch(() => null);

    expect((await shop()).state).toBe(SandboxState.Failed);
  });

  it('does not say running while the machine is still waking', async () => {
    const { deps, store, machine, clock } = await runningShop();
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });

    expect((await openHosted(deps, inputFor(PROJ_A, 'shop'))).outcome).toBe(Outcome.Started);
  });

  it('routes open to dedicated when the team grows, while creator keeps status until deleted', async () => {
    const { deps, store, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const hostedRow = (await machineProjects.find(machine.id, PROJ_A))!;

    deps.alone = async () => false;
    const canHostAfterJoin = await canHost({
      env: deps.env,
      store,
      projectId: PROJ_A,
      orgId: ORG,
      alone: async () => false
    });
    const statusForAda = await isHosted({
      env: deps.env,
      store,
      projectId: PROJ_A,
      orgId: ORG,
      alone: async () => false,
      userId: 'ada',
      machineProjects
    });
    const statusForColleague = await isHosted({
      env: deps.env,
      store,
      projectId: PROJ_A,
      orgId: ORG,
      alone: async () => false,
      userId: 'bob',
      machineProjects
    });

    expect(canHostAfterJoin).toBe(false);
    expect(statusForAda).toBe(true);
    expect(statusForColleague).toBe(false);

    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }));

    expect(opened.outcome).toBe(Outcome.Started);
    expect(await store.byProject(PROJ_A)).not.toBeNull();
    expect((await machineProjects.find(hostedRow.sandboxId, PROJ_A))?.state).toBe(SandboxState.Deleted);

    const statusAfterDelete = await isHosted({
      env: deps.env,
      store,
      projectId: PROJ_A,
      orgId: ORG,
      alone: async () => false,
      userId: 'ada',
      machineProjects
    });

    expect(statusAfterDelete).toBe(false);
  });

  it('saves and stops a hosted copy before a colleague opens a dedicated machine', async () => {
    const { deps, provider, store, machineProjects, savedCalls, closed, makePersonalRunning } = setup();
    const order: string[] = [];
    const origSave = deps.savePlace!;
    deps.savePlace = async (row, projectId, place) => {
      order.push(`save:${projectId}`);

      return origSave(row, projectId, place);
    };
    const origCreate = provider.create.bind(provider);
    provider.create = async (spec) => {
      order.push(`create:${spec.name}`);

      return origCreate(spec);
    };

    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    const stopScript = stopHostScript(placeOf(PROJ_A, rowA.port));
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      if ((cmd.args ?? []).join(' ').includes(stopScript)) {
        order.push(`stop:${PROJ_A}`);
      }

      return origRun(name, cmd);
    };
    order.length = 0;

    deps.alone = async () => false;
    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }));

    expect(opened.outcome).toBe(Outcome.Started);
    expect(savedCalls.some((call) => call.projectId === PROJ_A)).toBe(true);
    expect(closed).toContain('sid-a');
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);
    expect(await store.byProject(PROJ_A)).not.toBeNull();
    expect(order[0]).toBe(`save:${PROJ_A}`);
    expect(order.indexOf(`stop:${PROJ_A}`)).toBeGreaterThan(0);
    expect(order.findIndex((item) => item.startsWith('create:'))).toBeGreaterThan(order.indexOf(`stop:${PROJ_A}`));
  });

  it('refuses move to dedicated when hosted copy cannot be saved and leaves it running', async () => {
    const { deps, store, machineProjects, makePersonalRunning } = setup(READY_ENV, { saveOk: () => false });
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });

    deps.alone = async () => false;
    const refused = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: PROJ_A });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Running);
    expect(await store.byProject(PROJ_A)).toBeNull();
  });

  it('marks stopped hosted rows deleted and refuses failed rows on a running machine if unsaved', async () => {
    const { deps, store, machineProjects, makePersonalRunning } = setup(READY_ENV, { saveOk: () => false });
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Stopped });

    deps.alone = async () => false;
    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }));

    expect(opened.outcome).toBe(Outcome.Started);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);
    expect(await store.byProject(PROJ_A)).not.toBeNull();

    deps.alone = async () => true;
    await openHosted(deps, inputFor(PROJ_B, 'blog', { userId: 'ada' }));
    deps.alone = async () => false;
    const rowB = (await machineProjects.find(machine.id, PROJ_B))!;
    await machineProjects.move(rowB.id, SandboxState.Creating, { state: SandboxState.Failed, baseSha: 'abc1234' });

    const refused = await openSandbox(deps as Deps, inputFor(PROJ_B, 'blog', { userId: 'bob' }));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: PROJ_B });
    expect((await machineProjects.find(machine.id, PROJ_B))?.state).toBe(SandboxState.Failed);
    expect(await store.byProject(PROJ_B)).toBeNull();
  });

  it('real-box: reopen keeps an edited file and detects empty vs incomplete folders', async () => {
    const box = realBox(Fetched.Whole);
    try {
      box.write('src/page.tsx', 'edited by user');
      const place = placeOf(PROJ_A, FIRST_HOSTED_PORT);
      const p = pathsOf(place);
      const root = join(box.app, '..');
      const projectRoot = join(root, 'projects', PROJ_A);
      mkdirSync(join(projectRoot, 'app'), { recursive: true });
      writeFileSync(join(projectRoot, 'app', 'page.tsx'), 'edited by user');
      writeFileSync(join(projectRoot, '.feega-files'), '');

      const complete = (await box.run(diskStateProbe(place))).trim();
      expect(complete).toBe('complete');
      expect(readFileSync(join(projectRoot, 'app', 'page.tsx'), 'utf8')).toBe('edited by user');

      rmSync(join(projectRoot, '.feega-files'));
      const incomplete = (await box.run(diskStateProbe(place))).trim();
      expect(incomplete).toBe('incomplete');

      rmSync(join(projectRoot, 'app', 'page.tsx'));
      const empty = (await box.run(diskStateProbe(place))).trim();
      expect(empty).toBe('empty');
      expect(existsSync(p.app)).toBe(false);
    } finally {
      box.discard();
    }
  });

  it('real-box: stop of one leaves the other process alive', async () => {
    const box = realBox(Fetched.Nothing);
    const root = join(box.app, '..');
    const placeA = placeOf(PROJ_A, FIRST_HOSTED_PORT);
    const placeB = placeOf(PROJ_B, FIRST_HOSTED_PORT + 1);
    const appA = join(root, 'projects', PROJ_A, 'app');
    const appB = join(root, 'projects', PROJ_B, 'app');
    mkdirSync(appA, { recursive: true });
    mkdirSync(appB, { recursive: true });
    const procA = spawn('node', ['-e', 'setInterval(() => {}, 1000)', appA], { stdio: 'ignore' });
    const procB = spawn('node', ['-e', 'setInterval(() => {}, 1000)', appB], { stdio: 'ignore' });
    try {
      writeFileSync(join(root, 'projects', PROJ_A, 'feega.pid'), String(procA.pid));
      writeFileSync(join(root, 'projects', PROJ_B, 'feega.pid'), String(procB.pid));

      const ended = once(procA, 'exit');
      await box.run(stopHostScript(placeA));
      await ended;

      expect(procA.signalCode).toBe('SIGTERM');
      expect(() => process.kill(procB.pid!, 0)).not.toThrow();
    } finally {
      try {
        procA.kill('SIGKILL');
      } catch {}
      try {
        procB.kill('SIGKILL');
      } catch {}
      box.discard();
    }
  });

  it('real-box: reopening one project spares another that took its old process number', async () => {
    const box = realBox(Fetched.Nothing);
    const root = join(box.app, '..');
    const placeA = placeOf(PROJ_A, FIRST_HOSTED_PORT);
    const { deps, provider, machineProjects, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    answerDisk(placeA, 'complete');
    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });
    const scripts = provider.calls.filter((call) => call.op === 'run').map((call) => JSON.stringify(call.args));
    const restart = scripts.find((cmd) => cmd.includes('--port') && cmd.includes(pathsOf(placeA).pid)) ?? '';

    expect((await machineProjects.find(machine.id, PROJ_A))?.port).toBe(FIRST_HOSTED_PORT);
    expect(restart.indexOf('command -v ps')).toBeGreaterThan(-1);
    expect(restart.indexOf('command -v ps')).toBeLessThan(restart.indexOf('mark begin'));

    mkdirSync(join(root, 'projects', PROJ_A, 'app'), { recursive: true });
    const other = spawn('node', ['-e', 'setInterval(() => {}, 1000)', join(root, 'projects', PROJ_B, 'app')], { stdio: 'ignore' });
    try {
      writeFileSync(join(root, 'projects', PROJ_A, 'feega.pid'), String(other.pid));
      await box.run(stopHostScript(placeA));
      expect(other.exitCode).toBeNull();
      expect(() => process.kill(other.pid!, 0)).not.toThrow();
      expect(existsSync(join(root, 'projects', PROJ_A, 'feega.pid'))).toBe(false);
    } finally {
      other.kill('SIGKILL');
      box.discard();
    }
  });

  it('real-box: a stale pid does not kill a stranger', async () => {
    const box = realBox(Fetched.Nothing);
    const root = join(box.app, '..');
    const placeA = placeOf(PROJ_A, FIRST_HOSTED_PORT);
    mkdirSync(join(root, 'projects', PROJ_A, 'app'), { recursive: true });
    const stranger = spawn('node', ['-e', 'setInterval(() => {}, 1000)', 'unrelated-stranger'], { stdio: 'ignore' });
    try {
      writeFileSync(join(root, 'projects', PROJ_A, 'feega.pid'), String(stranger.pid));

      await box.run(stopHostScript(placeA));

      expect(() => process.kill(stranger.pid!, 0)).not.toThrow();
      expect(existsSync(join(root, 'projects', PROJ_A, 'feega.pid'))).toBe(false);
    } finally {
      try {
        stranger.kill('SIGKILL');
      } catch {}
      box.discard();
    }
  });

  it('delivers the project credential after makeRoot and before starting on first boot', async () => {
    const placeA = placeOf(PROJ_A, FIRST_HOSTED_PORT);
    const credFile = pathsOf(placeA).credential;
    const { deps, provider, makePersonalRunning, answerDisk } = setup();
    const events: string[] = [];
    deps.credential = async (row, projectId) => {
      events.push(`cred:${row.id}:${projectId ?? ''}`);

      return { token: `fmc_${projectId}`, expiresAtMs: NOW + 60_000 };
    };
    const origWrite = provider.write.bind(provider);
    provider.write = async (name, path, bytes) => {
      if (path === credFile) {
        events.push(`write:${path}`);
      }

      return origWrite(name, path, bytes);
    };
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      const text = (cmd.args ?? []).join(' ');
      if (text.includes(`mkdir -p ${placeA.root}`)) {
        events.push(`mkdir:${placeA.root}`);
      }
      if (text.includes(`chmod 600 ${credFile}`)) {
        events.push(`chmod:${credFile}`);
      }
      if (text.includes('repo.tgz') && text.includes('--port')) {
        events.push('boot');
      }

      return origRun(name, cmd);
    };
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    answerDisk(placeA, 'empty');
    events.length = 0;

    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(events.slice(0, 4)).toEqual([`mkdir:${placeA.root}`, `cred:${machine.id}:${PROJ_A}`, `write:${credFile}`, `chmod:${credFile}`]);
    expect(events.indexOf('boot')).toBeGreaterThan(events.indexOf(`chmod:${credFile}`));
  });

  it('delivers the project credential before restarting from disk', async () => {
    const placeA = placeOf(PROJ_A, FIRST_HOSTED_PORT);
    const credFile = pathsOf(placeA).credential;
    const { deps, provider, makePersonalRunning, answerDisk } = setup();
    const events: string[] = [];
    deps.credential = async (row, projectId) => {
      events.push(`cred:${row.id}:${projectId ?? ''}`);

      return { token: `fmc_${projectId}`, expiresAtMs: NOW + 60_000 };
    };
    const origWrite = provider.write.bind(provider);
    provider.write = async (name, path, bytes) => {
      if (path === credFile) {
        events.push(`write:${path}`);
      }

      return origWrite(name, path, bytes);
    };
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      const text = (cmd.args ?? []).join(' ');
      if (text.includes(`chmod 600 ${credFile}`)) {
        events.push(`chmod:${credFile}`);
      }
      if (text.includes('--port') && text.includes(pathsOf(placeA).pid)) {
        events.push('restart');
      }

      return origRun(name, cmd);
    };
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    answerDisk(placeA, 'complete');
    events.length = 0;

    await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(events).toEqual([`cred:${machine.id}:${PROJ_A}`, `write:${credFile}`, `chmod:${credFile}`, 'restart']);
  });

  it('refuses clearHosted on a stopped machine when takeDisk cannot prove the work is saved', async () => {
    const { deps, provider, store, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    provider.kill(machine.providerName);
    await store.move(machine.id, [SandboxState.Running], SandboxState.Stopped, { stoppedAtMs: NOW });

    const result = await clearHosted(deps as Deps, PROJ_A);

    expect(result).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: PROJ_A });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Running);
    expect(provider.calls.some((call) => call.op === 'start' && call.name === machine.providerName)).toBe(true);
    expect(provider.calls.some((call) => call.op === 'stop' && call.name === machine.providerName)).toBe(true);
  });

  it('drops the row, closes the share, and records a reconcile note when the stopped machine is missing at provider', async () => {
    const { deps, provider, store, machineProjects, closed, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    provider.boxes.delete(machine.providerName);
    await store.move(machine.id, [SandboxState.Running], SandboxState.Stopped, { stoppedAtMs: NOW });

    const result = await clearHosted(deps as Deps, PROJ_A);

    expect(result).toBeNull();
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);
    expect(closed).toContain('sid-a');
    expect((await store.reconcilesSince(0)).some((entry) => entry.action === ReconcileAction.Close)).toBe(true);
  });

  it('drops a hosted row with null baseSha without saving when stopping or clearing', async () => {
    const { deps, provider, store, machineProjects, savedCalls, makePersonalRunning } = setup(READY_ENV, { saveOk: () => false });
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, rowA.state, { baseSha: null });
    expect((await machineProjects.find(machine.id, PROJ_A))?.baseSha).toBeNull();

    const cleared = await clearHosted(deps as Deps, PROJ_A);

    expect(cleared).toBeNull();
    expect(savedCalls).toHaveLength(0);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);
    expect(provider.calls.some((call) => call.op === 'run' && JSON.stringify(call.args).includes(JSON.stringify(stopHostScript(placeOf(PROJ_A, rowA.port))).slice(1, -1)))).toBe(true);

    await openHosted(deps, inputFor(PROJ_B, 'blog', { userId: 'ada' }));
    const rowB = (await machineProjects.find(machine.id, PROJ_B))!;
    await machineProjects.move(rowB.id, SandboxState.Creating, { state: SandboxState.Failed, baseSha: null });
    const clearedFailed = await clearHosted(deps as Deps, PROJ_B);

    expect(clearedFailed).toBeNull();
    expect(savedCalls).toHaveLength(0);
    expect((await machineProjects.find(machine.id, PROJ_B))?.state).toBe(SandboxState.Deleted);
    expect(provider.calls.some((call) => call.op === 'run' && JSON.stringify(call.args).includes(JSON.stringify(stopHostScript(placeOf(PROJ_B, rowB.port))).slice(1, -1)))).toBe(true);
    expect(await store.byProject(PROJ_A)).toBeNull();
  });

  it('uses unsavedOf when savePlace is not configured', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup();
    delete deps.savePlace;
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    provider.setChanges(machine.providerName, 0);

    expect(await clearHosted(deps as Deps, PROJ_A)).toBeNull();
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);

    await openHosted(deps, inputFor(PROJ_B, 'blog', { userId: 'ada' }));
    const rowB = (await machineProjects.find(machine.id, PROJ_B))!;
    await machineProjects.move(rowB.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-b' });
    provider.setChanges(machine.providerName, 2);

    expect(await clearHosted(deps as Deps, PROJ_B)).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: PROJ_B });
    expect((await machineProjects.find(machine.id, PROJ_B))?.state).toBe(SandboxState.Running);
  });

  it('keeps isHosted and clearHosted working for existing hosted rows when CLOUD_ONE_MACHINE is off', async () => {
    const { deps, store, machineProjects, savedCalls, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    deps.env = { ...READY_ENV, CLOUD_ONE_MACHINE: undefined };

    const hosted = await isHosted({
      env: deps.env,
      store,
      projectId: PROJ_A,
      orgId: ORG,
      alone: async () => false,
      userId: 'ada',
      machineProjects
    });
    expect(hosted).toBe(true);

    deps.alone = async () => false;
    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }));

    expect(opened.outcome).toBe(Outcome.Started);
    expect(savedCalls.some((call) => call.projectId === PROJ_A)).toBe(true);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);
    expect(await store.byProject(PROJ_A)).not.toBeNull();
  });

  it('undoes hosted claim when alone changes during openHosted', async () => {
    const { deps, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_B, 'blog', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    deps.alone = async () => false;

    const opened = await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));

    expect(opened).toMatchObject({ outcome: Outcome.Refused, why: Refusal.NotReady });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);
  });

  it('re-checks hosted rows after inserting dedicated row in create and undoes insert if clearHosted refuses', async () => {
    const { deps, store, machineProjects, makePersonalRunning } = setup(READY_ENV, { saveOk: () => false });
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    const origByProject = machineProjects.byProject.bind(machineProjects);
    let calls = 0;
    machineProjects.byProject = async (projectId) => {
      calls += 1;
      if (calls === 1) {
        return [];
      }

      return origByProject(projectId);
    };

    deps.alone = async () => false;
    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }));

    expect(opened).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: PROJ_A });
    expect((await store.byProject(PROJ_A))?.state).toBe(SandboxState.Deleted);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Running);
  });

  it('evicts as many oldest hosted projects as needed when the plan shrinks and refuses when room is zero', async () => {
    const plan100 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 4, peopleAtOnce: 10 };
    const plan20 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 2, peopleAtOnce: 3 };
    const { deps, store, machineProjects, clock, makePersonalRunning } = setup();
    deps.personalIds = async (ids) => new Set(ids.filter((id) => id === PERSONAL));
    await openHosted(deps, inputFor(PROJ_A, 'a', { allowance: plan100 }));
    const machine = await makePersonalRunning();
    for (const [index, [id, name]] of [
      [PROJ_A, 'a'],
      [PROJ_B, 'b'],
      [PROJ_C, 'c'],
      [PROJ_D, 'd']
    ].entries()) {
      clock.nowMs = NOW + index * 1_000;
      await openHosted(deps, inputFor(id, name, { allowance: plan100 }));
      const row = (await machineProjects.find(machine.id, id))!;
      if (row.state === SandboxState.Creating) {
        await machineProjects.move(row.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: clock.nowMs, lastActivityAtMs: clock.nowMs, shareSessionId: `sid-${name}` });
      }
    }

    const projE = '77777777-7777-4777-8777-777777777777';
    const opened = await openHosted(deps, inputFor(projE, 'e', { allowance: plan20 }));

    expect(opened.outcome).toBe(Outcome.Started);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Stopped);
    expect((await machineProjects.find(machine.id, PROJ_B))?.state).toBe(SandboxState.Stopped);
    expect((await machineProjects.find(machine.id, PROJ_C))?.state).toBe(SandboxState.Stopped);
    expect((await machineProjects.find(machine.id, PROJ_D))?.state).toBe(SandboxState.Running);

    await store.insert({ orgId: ORG, projectId: '88888888-8888-4888-8888-888888888888', providerName: 'fs-d1', region: 'fra1', repo: 'acme/d1', shareSessionId: null, hostVersion: 'feega@0.5.9', createdBy: 'ada', baseSha: 'abc' }, NOW);
    await store.insert({ orgId: ORG, projectId: '99999999-9999-4999-9999-999999999999', providerName: 'fs-d2', region: 'fra1', repo: 'acme/d2', shareSessionId: null, hostVersion: 'feega@0.5.9', createdBy: 'ada', baseSha: 'abc' }, NOW);

    const refused = await openHosted(deps, inputFor('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'f', { allowance: plan20 }));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Denial.LimitConcurrent });
  });

  it('pauses the rival before clearing the hosted row so a refused rival leaves the hosted project running', async () => {
    const plan1 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 1, concurrentPerOrg: 5, peopleAtOnce: 3 };
    const { deps, provider, store, machineProjects, makePersonalRunning } = setup();
    deps.personalIds = async (ids) => new Set(ids.filter((id) => id === PERSONAL));
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    const rival = (await store.insert({ orgId: ORG, projectId: PROJ_B, providerName: 'fs-rival', region: 'fra1', repo: 'acme/rival', shareSessionId: null, hostVersion: 'feega@0.5.9', createdBy: 'bob', baseSha: 'abc' }, NOW))!;
    await provider.create({ name: rival.providerName, size: rival.size, tags: {}, timeoutMs: 60_000, networkPolicy: {} as never });
    await store.move(rival.id, [SandboxState.Creating], SandboxState.Running, { startedAtMs: NOW });
    provider.setChanges(rival.providerName, 2);

    deps.alone = async () => false;
    const refused = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob', allowance: plan1 }));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: PROJ_B });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Running);
  });

  it('leaves the project saved with no machine if create fails after clearHosted and succeeds on the next open', async () => {
    const { deps, provider, store, machineProjects, savedCalls, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    provider.failCreate();

    deps.alone = async () => false;
    await expect(openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }))).rejects.toThrow();
    expect(savedCalls.some((call) => call.projectId === PROJ_A)).toBe(true);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Deleted);
    expect((await store.byProject(PROJ_A))?.state).toBe(SandboxState.Failed);

    const fresh = fakeProvider(NOW);
    deps.provider = fresh;
    const retry = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop', { userId: 'bob' }));

    expect(retry.outcome).toBe(Outcome.Started);
    expect((await store.byProject(PROJ_A))?.state).toBe(SandboxState.Installing);
  });

  it('never calls personalSpace or creates anything in isHosted when switch is off and there are no rows', async () => {
    const { deps, store, machineProjects } = setup({ ...READY_ENV, CLOUD_ONE_MACHINE: undefined });
    const personalSpace = vi.fn(async () => PERSONAL);

    const hosted = await isHosted({
      env: deps.env,
      store,
      projectId: PROJ_A,
      orgId: ORG,
      alone: async () => true,
      userId: 'ada',
      machineProjects,
      personalSpace
    } as never);

    expect(hosted).toBe(false);
    expect(personalSpace).not.toHaveBeenCalled();
  });

  it('treats a non-running machine as not saved when savePlace is missing', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup();
    delete deps.savePlace;
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    provider.kill(machine.providerName);

    const result = await clearHosted(deps as Deps, PROJ_A);

    expect(result).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges, rival: PROJ_A });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Running);
  });

  it('stops a Failed hosted row on a serving machine even when baseSha is set and refuses NotReady if stop fails', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Failed, baseSha: 'abc1234', shareSessionId: 'sid-a' });
    provider.answer(stopHostScript(placeA), { exitCode: 1, stdout: '', stderr: 'stuck' });

    const refused = await clearHosted(deps as Deps, PROJ_A);

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Refusal.NotReady });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Failed);

    await machineProjects.move(rowA.id, SandboxState.Failed, { baseSha: null });
    const refusedNull = await clearHosted(deps as Deps, PROJ_A);

    expect(refusedNull).toMatchObject({ outcome: Outcome.Refused, why: Refusal.NotReady });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Failed);
  });

  it('does not stop a sleeping machine in takeDisk when inUse answers true', async () => {
    const { deps, provider, store, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop', { userId: 'ada' }));
    const machine = await makePersonalRunning();
    provider.kill(machine.providerName);
    await store.move(machine.id, [SandboxState.Running], SandboxState.Stopped, { stoppedAtMs: NOW });

    await takeDisk(
      { provider, saved: deps.saved, copies: deps.copies, nowMs: deps.nowMs, github: async () => null },
      { row: machine, projectId: PROJ_A, repo: 'acme/shop', baseSha: 'abc1234', place: placeOf(PROJ_A, FIRST_HOSTED_PORT) },
      { inUse: async () => true }
    );

    expect(provider.calls.some((call) => call.op === 'start' && call.name === machine.providerName)).toBe(true);
    expect(provider.calls.some((call) => call.op === 'stop' && call.name === machine.providerName)).toBe(false);
  });

  it('refuses LimitConcurrent before waking the personal machine when hostedRoom is zero', async () => {
    const plan1 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 1, peopleAtOnce: 3 };
    const { deps, provider, store } = setup();
    deps.personalIds = async (ids) => new Set(ids.filter((id) => id === PERSONAL));
    await store.insert(
      { orgId: ORG, projectId: PROJ_D, providerName: 'fs-ded', region: 'fra1', repo: 'acme/d', shareSessionId: null, hostVersion: 'feega@0.5.9', createdBy: 'ada', baseSha: 'abc' },
      NOW
    );

    const refused = await openHosted(deps, inputFor(PROJ_A, 'shop', { allowance: plan1 }));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Denial.LimitConcurrent });
    expect(await store.byProject(PERSONAL)).toBeNull();
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(0);
  });

  it('evicts oldest others when an already-running usable project exceeds room without blocking Running', async () => {
    const plan100 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 4, peopleAtOnce: 10 };
    const plan20 = { ...ROOMY_ALLOWANCE, concurrentPerUser: 2, peopleAtOnce: 3 };
    const { deps, machineProjects, clock, makePersonalRunning } = setup();
    deps.personalIds = async (ids) => new Set(ids.filter((id) => id === PERSONAL));
    await openHosted(deps, inputFor(PROJ_A, 'a', { allowance: plan100 }));
    const machine = await makePersonalRunning();
    for (const [index, [id, name]] of [
      [PROJ_A, 'a'],
      [PROJ_B, 'b'],
      [PROJ_C, 'c']
    ].entries()) {
      clock.nowMs = NOW + index * 1_000;
      await openHosted(deps, inputFor(id, name, { allowance: plan100 }));
      const row = (await machineProjects.find(machine.id, id))!;
      await machineProjects.move(row.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: clock.nowMs, lastActivityAtMs: clock.nowMs, shareSessionId: `sid-${name}` });
    }

    const res = await openHosted(deps, inputFor(PROJ_C, 'c', { allowance: plan20 }));

    expect(res).toMatchObject({ outcome: Outcome.Running, sid: 'sid-c' });
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Stopped);
  });

  it('keeps constant failure reasons when secrets cannot be read', async () => {
    const { deps, provider, machineProjects, makePersonalRunning, answerDisk } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    answerDisk(placeOf(PROJ_A, rowA.port), 'incomplete');
    const run = provider.run;
    provider.run = async (name, cmd) => (JSON.stringify(cmd.args).includes('echo cleared') ? { exitCode: 0, stdout: '', stderr: '' } : run(name, cmd));
    deps.projectEnv = async () => {
      throw new Error('secret vault down');
    };

    const status = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    expect(status.state).toBe(SandboxState.Failed);
    expect(status.failedReason).toBe('Incomplete files on disk');
  });

  it('real-box: setAside packs private files, clears project folder, leaves sibling intact, and rejects legacy or pack failure', async () => {
    const box = realBox(Fetched.Nothing);
    try {
      const root = join(box.app, '..');
      const placeA = placeOf(PROJ_A, FIRST_HOSTED_PORT);
      const placeB = placeOf(PROJ_B, FIRST_HOSTED_PORT + 1);
      const pA = pathsOf(placeA);
      const appA = join(root, 'projects', PROJ_A, 'app');
      const appB = join(root, 'projects', PROJ_B, 'app');
      mkdirSync(appA, { recursive: true });
      mkdirSync(appB, { recursive: true });
      writeFileSync(join(appA, '.env'), 'SECRET=keep-me\n');
      writeFileSync(join(appA, '.gitignore'), '.env\n');
      writeFileSync(join(appA, 'src.ts'), 'old code');
      writeFileSync(join(root, 'projects', PROJ_A, '.feega-files'), '');
      writeFileSync(join(root, 'projects', PROJ_A, '.feega-baseline'), '');
      writeFileSync(join(appB, 'keep.ts'), 'sibling');
      writeFileSync(join(root, 'projects', PROJ_B, '.feega-files'), '');

      await expect(setAside(box.run, LEGACY_PLACE)).rejects.toThrow();

      await box.run(`cd ${pA.app} && git init -q`);
      await setAside(box.run, placeA);

      expect((await box.run(diskStateProbe(placeA))).trim()).toBe('empty');
      expect(existsSync(join(root, 'projects', PROJ_A, 'app'))).toBe(false);
      expect(existsSync(join(root, 'projects', PROJ_A, '.feega-files'))).toBe(false);
      expect(existsSync(join(root, 'projects', PROJ_A, '.feega-private.tgz'))).toBe(true);
      expect(existsSync(join(root, 'projects', PROJ_A, '.feega-private.list'))).toBe(true);
      expect(existsSync(join(appB, 'keep.ts'))).toBe(true);
      expect((await box.run(diskStateProbe(placeB))).trim()).toBe('complete');

      const packed = await privateOf(box.run, placeA);
      expect(packed?.bytes).not.toBeNull();
      mkdirSync(appA, { recursive: true });
      await box.run(unpackPrivate(placeA));
      expect(readFileSync(join(appA, '.env'), 'utf8')).toBe('SECRET=keep-me\n');

      await setAside(box.run, placeA);
      expect(existsSync(appA)).toBe(false);
      mkdirSync(appA, { recursive: true });
      await box.run(unpackPrivate(placeA));
      expect(readFileSync(join(appA, '.env'), 'utf8')).toBe('SECRET=keep-me\n');

      writeFileSync(join(root, 'projects', PROJ_A, '.feega-files'), '');
      writeFileSync(join(appA, 'src.ts'), 'do not delete');
      const failRun = async () => 'NaN';
      await expect(setAside(failRun, placeA)).rejects.toThrow();
      const stuckRun = async (script: string) => (script.includes('echo cleared') ? '' : box.run(script));
      await expect(setAside(stuckRun, placeA)).rejects.toThrow('project files still there');
      expect(existsSync(join(appA, 'src.ts'))).toBe(true);
      expect(existsSync(join(root, 'projects', PROJ_A, '.feega-files'))).toBe(true);
    } finally {
      box.discard();
    }
  });
});
