import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { memoryCopies } from './copy';
import { sandboxStore, type SandboxRow } from './ledger-db';
import { type MachineProjectPatch, type MachineProjectRow, type MachineProjects } from './machine-projects';
import { placeOf, pathsOf, type Place } from './places';
import { Outcome, Refusal, StopResult, openSandbox, type Deps, type OpenInput } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';
import { MAX_HOSTED_PROJECTS, activityHosted, isHosted, oneMachineOn, openHosted, statusHosted, stopHosted, type HostedDeps } from './hosted-project';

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

function memoryProjects(): MachineProjects {
  const rows: MachineProjectRow[] = [];
  let seq = 0;

  const find = async (sandboxId: string, projectId: string): Promise<MachineProjectRow | null> =>
    rows.find((row) => row.sandboxId === sandboxId && row.projectId === projectId) ?? null;

  const list = async (sandboxId: string): Promise<MachineProjectRow[]> =>
    rows.filter((row) => row.sandboxId === sandboxId).sort((a, b) => a.port - b.port);

  const claim = async (sandboxId: string, projectId: string, orgId: string, userId: string): Promise<MachineProjectRow | null> => {
    const existing = await find(sandboxId, projectId);
    if (existing) {
      return existing;
    }

    const used = new Set((await list(sandboxId)).map((row) => row.port));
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
      baseSha: null,
      appDir: null,
      shareSessionId: null,
      port,
      createdBy: userId,
      createdAtMs: NOW,
      startedAtMs: null,
      stoppedAtMs: null,
      lastActivityAtMs: null
    };
    rows.push(row);

    return row;
  };

  const move = async (id: string, fromState: SandboxState, patch: MachineProjectPatch): Promise<MachineProjectRow | null> => {
    const row = rows.find((item) => item.id === id && item.state === fromState);
    if (!row) {
      return null;
    }

    Object.assign(row, patch);

    return { ...row };
  };

  return { find, list, claim, move };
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

function setup(env: Record<string, string | undefined> = READY_ENV, options: { alone?: boolean; saveOk?: (projectId: string) => boolean } = {}) {
  const provider = fakeProvider(NOW);
  const db = fakeDb({}, { unique: UNIQUE });
  const store = sandboxStore(db);
  const machineProjects = memoryProjects();
  const clock = { nowMs: NOW };
  const touched: string[] = [];
  const closed: string[] = [];
  const started: { projectId: string; projectName: string }[] = [];
  const savedCalls: { row: SandboxRow; projectId: string; place: Place }[] = [];

  const deps: HostedDeps = {
    provider,
    store,
    copies: memoryCopies(),
    env,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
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
      session: async (sid) => ({ sid, url: `https://${sid}.feega.cloud`, expiresAtMs: clock.nowMs + 3_600_000, ended: false }),
      start: async (request) => {
        started.push({ projectId: request.projectId, projectName: request.projectName });
        const sid = `sid${started.length}`;

        return { sid, url: `https://${sid}.feega.cloud`, expiresAtMs: clock.nowMs + 3_600_000, ended: false };
      },
      touch: async (sid) => void touched.push(sid),
      close: async (sid) => void closed.push(sid),
      hostToken: async ({ sid, expMs }) => `host-${sid}-${expMs}`
    }
  };

  const makePersonalRunning = async () => {
    const machine = (await store.byProject(PERSONAL))!;
    provider.setStage(machine.providerName, 'ready');
    await store.move(machine.id, [SandboxState.Creating, SandboxState.Installing, SandboxState.Starting], SandboxState.Running, { startedAtMs: clock.nowMs });

    return (await store.byProject(PERSONAL))!;
  };

  return { deps, provider, store, machineProjects, clock, touched, closed, started, savedCalls, makePersonalRunning };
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

    const opened = await openSandbox(deps as Deps, inputFor(PROJ_A, 'shop'));

    expect(opened.outcome).toBe(Outcome.Started);
    expect(await store.byProject(PROJ_A)).not.toBeNull();
    expect(await store.byProject(PERSONAL)).toBeNull();
  });

  it('gives two projects two folders, two ports, two shares and creates one machine', async () => {
    const { deps, provider, store, machineProjects, started, makePersonalRunning } = setup();

    const first = await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const second = await openHosted(deps, inputFor(PROJ_B, 'blog'));

    expect(first.outcome).toBe(Outcome.Started);
    expect(second.outcome).toBe(Outcome.Started);
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);

    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const rowB = (await machineProjects.find(machine.id, PROJ_B))!;
    expect(rowA.port).not.toBe(rowB.port);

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

  it('starts a project only once when two status calls race', async () => {
    const { deps, machineProjects, started, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const moveSpy = vi.spyOn(machineProjects, 'move');

    await Promise.all([
      statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' }),
      statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' })
    ]);

    expect(moveSpy).toHaveBeenCalled();
    expect(started.filter((entry) => entry.projectId === PROJ_A)).toHaveLength(1);
  });

  it('does not fail the machine or another project when one project fails', async () => {
    const { deps, provider, store, machineProjects, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    await openHosted(deps, inputFor(PROJ_B, 'blog'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const rowB = (await machineProjects.find(machine.id, PROJ_B))!;
    const placeA = placeOf(PROJ_A, rowA.port);
    const placeB = placeOf(PROJ_B, rowB.port);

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

  it('restarts the host when the machine woke up after sleep', async () => {
    const { deps, provider, store, machineProjects, clock, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;
    const placeA = placeOf(PROJ_A, rowA.port);

    await machineProjects.move(rowA.id, SandboxState.Creating, { state: SandboxState.Running, startedAtMs: NOW, shareSessionId: 'sid-a' });
    clock.nowMs = NOW + 60_000;
    await store.move(machine.id, [SandboxState.Running], SandboxState.Running, { startedAtMs: clock.nowMs });

    const status = await statusHosted(deps, { personalId: PERSONAL, project: { id: PROJ_A, name: 'shop', repo: 'acme/shop' }, userId: 'ada', orgId: ORG, sha: 'abc1234' });

    const restarts = provider.calls.filter((call) => call.op === 'run' && JSON.stringify(call.args).includes(pathsOf(placeA).pid) && JSON.stringify(call.args).includes('--port'));
    expect(status.state).toBe(SandboxState.Running);
    expect(restarts.length).toBeGreaterThan(0);
    expect((await machineProjects.find(machine.id, PROJ_A))?.startedAtMs).toBe(clock.nowMs);
  });

  it('stops the least recently used project when opening a fourth and refuses if unsaved', async () => {
    expect(MAX_HOSTED_PROJECTS).toBe(3);

    const { deps, machineProjects, clock, savedCalls, makePersonalRunning } = setup();
    await openHosted(deps, inputFor(PROJ_A, 'a'));
    const machine = await makePersonalRunning();
    clock.nowMs = NOW + 1_000;
    await openHosted(deps, inputFor(PROJ_B, 'b'));
    clock.nowMs = NOW + 2_000;
    await openHosted(deps, inputFor(PROJ_C, 'c'));

    await activityHosted(deps, { personalId: PERSONAL, projectId: PROJ_A, userId: 'ada' });
    clock.nowMs = NOW + 5_000;
    await activityHosted(deps, { personalId: PERSONAL, projectId: PROJ_C, userId: 'ada' });

    const fourth = await openHosted(deps, inputFor(PROJ_D, 'd'));

    expect(fourth.outcome).toBe(Outcome.Started);
    expect(savedCalls.some((call) => call.projectId === PROJ_B)).toBe(true);
    expect((await machineProjects.find(machine.id, PROJ_B))?.state).toBe(SandboxState.Stopped);

    const blocked = setup(READY_ENV, { saveOk: () => false });
    await openHosted(blocked.deps, inputFor(PROJ_A, 'a'));
    await openHosted(blocked.deps, inputFor(PROJ_B, 'b'));
    await openHosted(blocked.deps, inputFor(PROJ_C, 'c'));

    const refused = await openHosted(blocked.deps, inputFor(PROJ_D, 'd'));

    expect(refused).toMatchObject({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges });
  });

  it('refuses to stop when save says not saved and never stops the machine', async () => {
    const { deps, provider, machineProjects, makePersonalRunning } = setup(READY_ENV, { saveOk: () => false });
    await openHosted(deps, inputFor(PROJ_A, 'shop'));
    const machine = await makePersonalRunning();
    const rowA = (await machineProjects.find(machine.id, PROJ_A))!;

    const result = await stopHosted(deps, machine, rowA);

    expect(result).toBe(StopResult.Unsaved);
    expect((await machineProjects.find(machine.id, PROJ_A))?.state).toBe(SandboxState.Creating);
    expect(provider.calls.filter((call) => call.op === 'stop')).toHaveLength(0);
  });
});
