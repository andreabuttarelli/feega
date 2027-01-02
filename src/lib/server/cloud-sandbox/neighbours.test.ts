import { carriedProbe } from './machine-private';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { memorySaved, emptySaved } from './autosave';
import { autosaveAll } from './autosave-all';
import { NOT_FETCHED, Stage } from './bootstrap';
import { COPY_TTL_MS, memoryCopies } from './copy';
import { DiskState, diskStateProbe } from './hosted-project';
import { sandboxStore, type SandboxRow } from './ledger-db';
import type { MachineProjectRow, MachineProjects } from './machine-projects';
import { NeighbourScope, neighboursOf } from './neighbours';
import { EMPTY_TREE, ownRepoOf } from './own-files';
import { LEGACY_PLACE, pathsOf, placeOf, type Place } from './places';
import { ProviderKind } from './provider';
import { retire, Retired } from './retire';
import { UNUSED_DELETE_MS, UNUSED_NOTICE_MS } from './limits';
import { nameOf, Outcome, StopCause, StopResult, openSandbox, statusOf, stopSandbox, type Deps, type OpenInput } from './service';
import { settle } from './settled';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';
import { realBox, type RealBox } from './testing/real-box';

const ORG = '11111111-1111-4111-8111-111111111111';
const USER = '22222222-2222-4222-8222-222222222222';
const OWN = '33333333-3333-4333-8333-333333333333';
const ONE = '44444444-4444-4444-8444-444444444444';
const TWO = '55555555-5555-4555-8555-555555555555';
const SHA_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const SHA_B = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const SHA_C = 'cccccccccccccccccccccccccccccccccccccccc';
const NOW = 1_750_000_000_000;

const boxes: RealBox[] = [];

afterEach(() => {
  while (boxes.length) {
    boxes.pop()!.discard();
  }
});

function makeBox(): RealBox {
  const box = realBox();
  boxes.push(box);

  return box;
}

function seedPlace(box: RealBox, place: Place, file: string, text: string): void {
  const root = join(box.app, '..');
  const p = pathsOf(place);
  const rel = p.app.slice('/vercel/'.length);
  const app = join(root, rel);
  mkdirSync(app, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: app });
  writeFileSync(join(root, p.files.slice('/vercel/'.length)), '');
  const baseline = join(root, p.baseline.slice('/vercel/'.length));
  mkdirSync(dirname(baseline), { recursive: true });
  writeFileSync(baseline, '');
  const target = join(app, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
}

function fakeProjects(initial: MachineProjectRow[] = [], failList = false): MachineProjects {
  const rows = initial.map((row) => ({ ...row }));

  return {
    find: async (sandboxId, projectId) => rows.find((one) => one.sandboxId === sandboxId && one.projectId === projectId) ?? null,
    list: async (sandboxId) => {
      if (failList) {
        throw new Error('list unreadable');
      }

      return rows.filter((one) => one.sandboxId === sandboxId);
    },
    sharesOf: async (projectId) => rows.filter((one) => one.projectId === projectId).flatMap((one) => one.shareSessionId ?? []),
    byProject: async (projectId) => rows.filter((one) => one.projectId === projectId),
    claim: async () => null,
    move: async (id, fromState, patch) => {
      const idx = rows.findIndex((one) => one.id === id && one.state === fromState);
      if (idx === -1) {
        return null;
      }
      rows[idx] = { ...rows[idx], ...patch };

      return rows[idx];
    }
  };
}

function projectRow(over: Partial<MachineProjectRow> & { projectId: string; port: number }): MachineProjectRow {
  return {
    id: `mp-${over.projectId}`,
    sandboxId: 'sbx-1',
    orgId: ORG,
    state: SandboxState.Running,
    failedStage: null,
    baseSha: SHA_B,
    headSha: null,
    appDir: null,
    shareSessionId: 'sid-1',
    createdBy: USER,
    createdAtMs: NOW - 10_000,
    startedAtMs: NOW - 10_000,
    stoppedAtMs: null,
    lastActivityAtMs: NOW - 5_000,
    ...over
  };
}

async function seedDeps(over: Partial<Deps> = {}, rowOver: Partial<SandboxRow> = {}) {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: { cloud_sandboxes: ['project_id'] } }));
  const saved = memorySaved();
  const row = await store.insert(
    {
      orgId: ORG,
      projectId: OWN,
      provider: ProviderKind.Agent37,
      providerName: nameOf(ORG, OWN),
      region: 'fra1',
      repo: 'acme/own',
      shareSessionId: 'sid-own',
      hostVersion: '1.0.0',
      createdBy: USER,
      baseSha: SHA_A
    },
    NOW - 60_000
  );
  const moved = (await store.move(row!.id, [SandboxState.Creating], SandboxState.Running, { startedAtMs: NOW - 50_000, lastActivityAtMs: NOW - 40_000, deadlineAtMs: NOW + 60_000, ...rowOver }))!;
  await provider.create({ name: moved.providerName, tags: { app: 'feega-sandbox', org: ORG, project: OWN }, timeoutMs: 60_000, networkPolicy: 'deny-all' });

  const shares = {
    hosting: async () => null,
    session: async (sid: string) => ({ sid, url: 'https://share.test', expiresAtMs: NOW + 60_000, ended: false }),
    visitors: async () => 0,
    start: async () => ({ sid: 'sid-new', url: 'https://share.test', expiresAtMs: NOW + 60_000, ended: false }),
    touch: async () => undefined,
    close: async () => undefined,
    hostToken: async () => 'tok'
  };

  const deps: Deps = {
    provider,
    kind: ProviderKind.Agent37,
    store,
    shares,
    saved,
    env: { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj', SANDBOX_IDLE_DELETE: '2025-01-01' },
    projectEnv: async () => ({}),
    nowMs: () => NOW,
    host: { spec: 'feega@1.0.0' },
    region: 'fra1',
    ...over
  };

  return { deps, provider, store, saved, row: moved };
}

describe('neighboursOf', () => {
  it('lists active or all neighbours and maps null repo to ownRepoOf', async () => {
    const { row } = await seedDeps();
    const list = fakeProjects([
      projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, baseSha: SHA_B, state: SandboxState.Running }),
      projectRow({ sandboxId: row.id, projectId: TWO, port: 4703, baseSha: SHA_C, state: SandboxState.Stopped })
    ]);
    const repoOf = vi.fn(async (id: string) => (id === ONE ? 'acme/one' : null));

    const all = await neighboursOf({ machineProjects: list, repoOf }, row, NeighbourScope.All);
    expect(all.map((one) => ({ projectId: one.projectId, repo: one.repo, place: one.place }))).toEqual([
      { projectId: ONE, repo: 'acme/one', place: placeOf(ONE, 4702) },
      { projectId: TWO, repo: ownRepoOf(TWO), place: placeOf(TWO, 4703) }
    ]);

    const active = await neighboursOf({ machineProjects: list, repoOf }, row, NeighbourScope.Active);
    expect(active.map((one) => one.projectId)).toEqual([ONE]);

    const leftList = fakeProjects([
      projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, baseSha: SHA_B, state: SandboxState.Deleted }),
      projectRow({ sandboxId: row.id, projectId: TWO, port: 4703, baseSha: null, state: SandboxState.Deleted })
    ]);
    const left = await neighboursOf({ machineProjects: leftList, repoOf }, row, NeighbourScope.Left);
    expect(left.map((one) => one.projectId)).toEqual([ONE]);
  });

  it('throws when the list or a repo cannot be read', async () => {
    const { row } = await seedDeps();
    await expect(neighboursOf({ machineProjects: fakeProjects([], true), repoOf: async () => 'acme/x' }, row)).rejects.toThrow('list unreadable');

    const list = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702 })]);
    const badRepo = async () => {
      throw new Error('repo boom');
    };
    await expect(neighboursOf({ machineProjects: list, repoOf: badRepo }, row)).rejects.toThrow('repo boom');
  });

  it('returns empty without calling repoOf when there are no neighbours', async () => {
    const { row } = await seedDeps();
    const repoOf = vi.fn(async () => 'acme/x');

    expect(await neighboursOf({ repoOf }, row)).toEqual([]);
    expect(await neighboursOf({ machineProjects: fakeProjects([]), repoOf }, row)).toEqual([]);
    expect(repoOf).not.toHaveBeenCalled();
  });
});

describe('stopSandbox with neighbours', () => {
  it('saves both own and neighbour unsaved work before sleeping', async () => {
    const box = makeBox();
    const placeOne = placeOf(ONE, 4702);
    seedPlace(box, LEGACY_PLACE, 'src/own.ts', 'changed');
    seedPlace(box, placeOne, 'src/one.ts', 'changed');

    const saveOut = vi.fn(async () => true);
    const savePlace = vi.fn(async () => true);
    const list = fakeProjects([projectRow({ sandboxId: 'placeholder', projectId: ONE, port: 4702 })]);
    const { deps, provider, row } = await seedDeps({
      saveOut,
      savePlace,
      machineProjects: { ...list, list: async () => [projectRow({ sandboxId: row.id, projectId: ONE, port: 4702 })] },
      repoOf: async () => 'acme/one'
    });
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      if (cmd.cmd === 'bash' && cmd.args![0] === '-c' && cmd.args![1].includes('find ')) {
        return { exitCode: 0, stdout: await box.run(cmd.args![1]), stderr: '' };
      }

      return origRun(name, cmd);
    };

    const result = await stopSandbox(deps, row, StopCause.Idle);
    expect(result).toBe(StopResult.Stopped);
    expect(saveOut).toHaveBeenCalledTimes(1);
    expect(savePlace).toHaveBeenCalledWith(row, ONE, placeOne);
  });

  it('keeps the machine on when one neighbour fails and still tries the other', async () => {
    const placeOne = placeOf(ONE, 4702);
    const placeTwo = placeOf(TWO, 4703);
    const tried: string[] = [];
    const { deps, provider, row } = await seedDeps({
      saveOut: async () => true,
      savePlace: async (_row, projectId) => {
        tried.push(projectId);

        return projectId === TWO;
      },
      repoOf: async (id) => `acme/${id}`
    });
    deps.machineProjects = fakeProjects([
      projectRow({ sandboxId: row.id, projectId: ONE, port: 4702 }),
      projectRow({ sandboxId: row.id, projectId: TWO, port: 4703 })
    ]);
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      if (cmd.cmd === 'bash' && cmd.args![0] === '-c' && cmd.args![1].includes('find ')) {
        const stdout = cmd.args![1].includes(placeOne.root) || cmd.args![1].includes(placeTwo.root) ? '1\n' : '0\n';

        return { exitCode: 0, stdout, stderr: '' };
      }

      return origRun(name, cmd);
    };

    const result = await stopSandbox(deps, row, StopCause.Idle);
    expect(result).toBe(StopResult.Unsaved);
    expect(tried).toEqual([ONE, TWO]);
    expect(provider.calls.some((call) => call.op === 'stop' || call.op === 'sleep')).toBe(false);
  });

  it('still saves neighbours when own baseSha is null or EMPTY_TREE', async () => {
    for (const baseSha of [null, EMPTY_TREE]) {
      const savePlace = vi.fn(async () => true);
      const { deps, provider, row } = await seedDeps({ saveOut: async () => true, savePlace, repoOf: async () => 'acme/one' }, { baseSha });
      deps.machineProjects = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702 })]);
      const origRun = provider.run.bind(provider);
      provider.run = async (name, cmd) => {
        if (cmd.cmd === 'bash' && cmd.args![0] === '-c' && cmd.args![1].includes('find ')) {
          return { exitCode: 0, stdout: cmd.args![1].includes(placeOf(ONE, 4702).root) ? '1\n' : '0\n', stderr: '' };
        }

        return origRun(name, cmd);
      };

      expect(await stopSandbox(deps, row, StopCause.Idle)).toBe(StopResult.Stopped);
      expect(savePlace).toHaveBeenCalledTimes(1);
    }
  });

  it('refuses stop when the neighbour list is unreadable', async () => {
    const { deps, provider, row } = await seedDeps({
      saveOut: async () => true,
      machineProjects: fakeProjects([], true),
      repoOf: async () => 'acme/one'
    });

    await expect(stopSandbox(deps, row, StopCause.Idle)).rejects.toThrow('list unreadable');
    expect(provider.calls.some((call) => call.op === 'stop' || call.op === 'sleep')).toBe(false);
  });

  it('makes the same provider calls when there are no neighbours', async () => {
    const without = await seedDeps({ saveOut: async () => true });
    const withEmpty = await seedDeps({ saveOut: async () => true, machineProjects: fakeProjects([]), repoOf: async () => 'acme/one' });

    await stopSandbox(without.deps, without.row, StopCause.Idle);
    await stopSandbox(withEmpty.deps, withEmpty.row, StopCause.Idle);

    expect(withEmpty.provider.calls.map((c) => c.op)).toEqual(without.provider.calls.map((c) => c.op));
  });
});

describe('rebuild and retire with neighbours', () => {
  it('keeps the old machine when a neighbour disk is not proven on rebuild', async () => {
    const { deps, provider, saved, row } = await seedDeps({ repoOf: async () => 'acme/one' });
    const oldName = row.providerName;
    const newName = `${oldName}-b`;
    await provider.create({ name: newName, tags: { app: 'feega-sandbox', org: ORG, project: OWN }, timeoutMs: 60_000, networkPolicy: 'deny-all' });
    provider.setStage(newName, Stage.Ready);
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, NOW), taken: [oldName] });
    await saved.put(ONE, emptySaved(ORG, SHA_B, NOW));
    deps.machineProjects = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702 })]);
    await deps.store.move(row.id, [SandboxState.Running], SandboxState.Starting, { providerName: newName });
    await provider.write(newName, '/vercel/.feega-rebuild-of', `${oldName} ${SHA_A}`);
    provider.answer('rev-parse', { exitCode: 0, stdout: 'true', stderr: '' });

    await statusOf(deps, { projectId: OWN });

    expect(provider.boxes.has(oldName)).toBe(true);
    expect(provider.calls.some((call) => call.op === 'remove' && call.name === oldName)).toBe(false);
  });

  it.each([
    { arrived: true, removed: true },
    { arrived: false, removed: false }
  ])('removes the old machine only once the files of a project that left arrived: $arrived', async ({ arrived, removed }) => {
    const { deps, provider, saved, row } = await seedDeps({ repoOf: async () => 'acme/one' });
    const oldName = row.providerName;
    const newName = `${oldName}-b`;
    await provider.create({ name: newName, tags: { app: 'feega-sandbox', org: ORG, project: OWN }, timeoutMs: 60_000, networkPolicy: 'deny-all' });
    provider.setStage(newName, Stage.Ready);
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, NOW), taken: [oldName] });
    await saved.put(ONE, { ...emptySaved(ORG, SHA_B, NOW), taken: ['fs-dedicated'] });
    deps.machineProjects = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Deleted })]);
    await deps.store.move(row.id, [SandboxState.Running], SandboxState.Starting, { providerName: newName });
    await provider.write(newName, '/vercel/.feega-rebuild-of', `${oldName} ${SHA_A}`);
    provider.answer('rev-parse', { exitCode: 0, stdout: 'true', stderr: '' });
    const probe = carriedProbe(placeOf(ONE, 4702));
    const run = provider.run.bind(provider);
    provider.run = async (name, cmd) => (cmd.args?.includes(probe) ? { exitCode: 0, stdout: arrived ? '' : 'missed\n', stderr: '' } : run(name, cmd));

    await statusOf(deps, { projectId: OWN });

    expect(provider.boxes.has(oldName)).toBe(!removed);
    expect((await saved.get(ONE))?.taken).toEqual(['fs-dedicated']);
  });

  it('hands neighbour private files back to the neighbour place and keeps diskStateProbe empty', async () => {
    const box = makeBox();
    const placeOne = placeOf(ONE, 4702);
    const pOne = pathsOf(placeOne);
    const privateBytes = Buffer.from('tar-bytes');
    const { deps, provider, store, saved, row } = await seedDeps({ repoOf: async () => 'acme/one' });
    const oldName = row.providerName;
    provider.kill(oldName);
    await store.move(row.id, [SandboxState.Running], SandboxState.Failed);
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, NOW), taken: [oldName] });
    await saved.put(ONE, { ...emptySaved(ORG, SHA_B, NOW), taken: [oldName] });
    deps.machineProjects = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Running })]);
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      const script = cmd.args![1] ?? '';
      if (script.includes('write-tree')) {
        return { exitCode: 0, stdout: NOT_FETCHED, stderr: '' };
      }
      if (script.startsWith('node -e')) {
        return { exitCode: 0, stdout: '0', stderr: '' };
      }
      if (script.includes('.feega-private.list')) {
        return { exitCode: 0, stdout: script.includes('stat -c %s') ? String(privateBytes.length) : `${privateBytes.length} .env\n`, stderr: '' };
      }
      if (script.includes('base64')) {
        return { exitCode: 0, stdout: privateBytes.toString('base64'), stderr: '' };
      }

      return origRun(name, cmd);
    };

    const input: OpenInput = {
      userId: USER,
      orgId: ORG,
      project: { id: OWN, name: 'own', repo: 'acme/own' },
      sha: SHA_A,
      githubToken: 'gh_secret',
      account: TRUSTED_ACCOUNT,
      allowance: ROOMY_ALLOWANCE
    };

    const opened = await openSandbox(deps, input);
    expect(opened).toMatchObject({ outcome: Outcome.Started });

    const writes = provider.calls.filter((call) => call.op === 'write');
    expect(writes.some((call) => call.args === pOne.private)).toBe(true);
    expect(writes.some((call) => call.args === pOne.privateList)).toBe(true);

    const root = join(box.app, '..');
    const relRoot = placeOne.root.slice('/vercel/'.length);
    mkdirSync(join(root, relRoot), { recursive: true });
    writeFileSync(join(root, pOne.private.slice('/vercel/'.length)), privateBytes);
    writeFileSync(join(root, pOne.privateList.slice('/vercel/'.length)), `${privateBytes.length} .env\n`);
    expect((await box.run(diskStateProbe(placeOne))).trim()).toBe(DiskState.Empty);

    const after = await deps.machineProjects.find(row.id, ONE);
    expect(after?.state).toBe(SandboxState.Creating);
  });

  const rebuiltInput: OpenInput = {
    userId: USER,
    orgId: ORG,
    project: { id: OWN, name: 'own', repo: 'acme/own' },
    sha: SHA_A,
    githubToken: 'gh_secret',
    account: TRUSTED_ACCOUNT,
    allowance: ROOMY_ALLOWANCE
  };

  const diskAnswers = (provider: ReturnType<typeof fakeProvider>, fail: (script: string) => boolean = () => false) => {
    const privateBytes = Buffer.from('tar-bytes');
    const origRun = provider.run.bind(provider);
    provider.run = async (name, cmd) => {
      const script = cmd.args![1] ?? '';
      if (fail(script)) {
        throw new Error('cannot read');
      }
      if (script.includes('write-tree')) {
        return { exitCode: 0, stdout: NOT_FETCHED, stderr: '' };
      }
      if (script.startsWith('node -e')) {
        return { exitCode: 0, stdout: '0', stderr: '' };
      }
      if (script.includes('.feega-private.list')) {
        return { exitCode: 0, stdout: script.includes('stat -c %s') ? String(privateBytes.length) : `${privateBytes.length} .env\n`, stderr: '' };
      }
      if (script.includes('base64')) {
        return { exitCode: 0, stdout: privateBytes.toString('base64'), stderr: '' };
      }

      return origRun(name, cmd);
    };
  };

  const stoppedWithTwo = async (fail?: (script: string) => boolean) => {
    const { deps, provider, store, saved, row } = await seedDeps({ repoOf: async (id) => `acme/${id}` });
    const oldName = row.providerName;
    provider.kill(oldName);
    await store.move(row.id, [SandboxState.Running], SandboxState.Failed);
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, NOW), taken: [oldName] });
    await saved.put(ONE, { ...emptySaved(ORG, SHA_B, NOW), taken: [oldName] });
    await saved.put(TWO, { ...emptySaved(ORG, SHA_C, NOW), taken: [oldName] });
    deps.machineProjects = fakeProjects([
      projectRow({ sandboxId: row.id, projectId: ONE, port: 4702 }),
      projectRow({ sandboxId: row.id, projectId: TWO, port: 4703 })
    ]);
    diskAnswers(provider, fail);
    provider.calls.length = 0;

    return { deps, provider, oldName, saved, row };
  };

  it('wakes the old machine once and stops it once for every neighbour', async () => {
    const { deps, provider, oldName } = await stoppedWithTwo();

    const opened = await openSandbox(deps, rebuiltInput);

    expect(opened).toMatchObject({ outcome: Outcome.Started });
    expect(provider.calls.filter((call) => call.op === 'start' && call.name === oldName)).toHaveLength(1);
    expect(provider.calls.filter((call) => call.op === 'stop' && call.name === oldName)).toHaveLength(1);
    const writes = provider.calls.filter((call) => call.op === 'write');
    expect(writes.some((call) => call.args === pathsOf(placeOf(ONE, 4702)).privateList)).toBe(true);
    expect(writes.some((call) => call.args === pathsOf(placeOf(TWO, 4703)).privateList)).toBe(true);
  });

  it('stops the old machine once even when one project cannot be read', async () => {
    const failed = pathsOf(placeOf(ONE, 4702)).privateList;
    const { deps, provider, oldName } = await stoppedWithTwo((script) => script.includes(failed));

    const opened = await openSandbox(deps, rebuiltInput);

    expect(opened).toMatchObject({ outcome: Outcome.Started });
    expect(provider.calls.filter((call) => call.op === 'start' && call.name === oldName)).toHaveLength(1);
    expect(provider.calls.filter((call) => call.op === 'stop' && call.name === oldName)).toHaveLength(1);
    const writes = provider.calls.filter((call) => call.op === 'write');
    expect(writes.some((call) => call.args === pathsOf(placeOf(TWO, 4703)).privateList)).toBe(true);
  });

  it.each([
    { read: true, safe: true },
    { read: false, safe: false }
  ])('calls the old machine safe to delete only when the files of a project that left were read: $read', async ({ read, safe }) => {
    const left = pathsOf(placeOf(ONE, 4702)).privateList;
    const { deps, saved, row, oldName } = await stoppedWithTwo((script) => !read && script.includes(left));
    deps.machineProjects = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Deleted })]);

    await openSandbox(deps, rebuiltInput);

    expect((await saved.get(OWN))?.taken?.includes(oldName) ?? false).toBe(safe);
  });

  it('keeps an idle machine when a stopped neighbour is unproven', async () => {
    const oldMs = NOW - UNUSED_DELETE_MS - UNUSED_NOTICE_MS - 1_000;
    const { deps, saved, row } = await seedDeps(
      { alert: async () => undefined, repoOf: async () => 'acme/one' },
      { lastActivityAtMs: oldMs, startedAtMs: oldMs }
    );
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, oldMs), cleanAtMs: oldMs + 100, noticedAtMs: oldMs + 100 });
    await saved.put(ONE, { ...emptySaved(ORG, SHA_B, oldMs), cleanAtMs: null });
    deps.machineProjects = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Stopped })]);

    expect(await retire(deps, { ...row, lastActivityAtMs: oldMs })).toBe(Retired.Kept);
  });

  it('deletes an idle machine when a neighbour copy is newer than that project', async () => {
    const machineLife = NOW - UNUSED_DELETE_MS - 10 * 24 * 3_600_000;
    const neighbourLife = NOW - UNUSED_DELETE_MS - 20 * 24 * 3_600_000;
    const copyAt = NOW - UNUSED_DELETE_MS - 15 * 24 * 3_600_000;
    const { deps, saved, row } = await seedDeps(
      { alert: async () => undefined, repoOf: async (id) => ownRepoOf(id) },
      { lastActivityAtMs: machineLife, startedAtMs: machineLife }
    );
    const copies = memoryCopies();
    const path = `${ORG}/${ONE}/copy.tgz`;
    await copies.put(path, new Uint8Array([1, 2, 3]));
    deps.copies = copies;
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, machineLife), cleanAtMs: machineLife, noticedAtMs: machineLife });
    await saved.put(ONE, { ...emptySaved(ORG, SHA_B, neighbourLife), copy: { path, expiresAtMs: copyAt + COPY_TTL_MS } });
    deps.machineProjects = fakeProjects([
      projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Stopped, startedAtMs: neighbourLife, lastActivityAtMs: neighbourLife })
    ]);

    expect(await retire(deps, row)).toBe(Retired.Deleted);
  });

  const idleFor = async (neighbour: Partial<MachineProjectRow>, cleanAtMs: number | null) => {
    const life = NOW - UNUSED_DELETE_MS - 10 * 24 * 3_600_000;
    const { deps, saved, row } = await seedDeps({ alert: async () => undefined, repoOf: async () => 'acme/one' }, { lastActivityAtMs: life, startedAtMs: life });
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, life), cleanAtMs: life, noticedAtMs: life });
    await saved.put(ONE, { ...emptySaved(ORG, SHA_B, life), cleanAtMs });
    deps.machineProjects = fakeProjects([projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Stopped, ...neighbour })]);

    return retire(deps, row);
  };

  it('keeps an idle machine when nothing says a neighbour was saved and its last use is unknown', async () => {
    expect(await idleFor({ startedAtMs: null, lastActivityAtMs: null }, null)).toBe(Retired.Kept);
  });

  it('keeps a machine whose neighbour was used recently', async () => {
    expect(await idleFor({ startedAtMs: NOW - 3_600_000, lastActivityAtMs: NOW - 3_600_000 }, NOW)).toBe(Retired.Kept);
  });

  it('keeps an idle machine when a deleted hosted row still has a baseSha', async () => {
    const life = NOW - UNUSED_DELETE_MS - 10 * 24 * 3_600_000;
    const { deps, saved, row } = await seedDeps({ alert: async () => undefined, repoOf: async () => 'acme/one' }, { lastActivityAtMs: life, startedAtMs: life });
    await saved.put(OWN, { ...emptySaved(ORG, SHA_A, life), cleanAtMs: life, noticedAtMs: life });
    await saved.put(ONE, { ...emptySaved(ORG, SHA_B, life), cleanAtMs: life });
    deps.machineProjects = fakeProjects([
      projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Deleted, baseSha: SHA_B, startedAtMs: life, lastActivityAtMs: life })
    ]);

    expect(await retire(deps, row)).toBe(Retired.Kept);
  });
});

describe('autosaveAll and settle with neighbours', () => {
  it('ticks running neighbours even when own baseSha is null and continues past errors', async () => {
    const { deps, row, saved } = await seedDeps({ repoOf: async () => 'acme/one' }, { baseSha: null });
    const touched: string[] = [];
    deps.machineProjects = fakeProjects([
      projectRow({ sandboxId: row.id, projectId: ONE, port: 4702, state: SandboxState.Running }),
      projectRow({ sandboxId: row.id, projectId: TWO, port: 4703, state: SandboxState.Warning })
    ]);
    const origRun = deps.provider.run.bind(deps.provider);
    deps.provider.run = async (name, cmd) => {
      if (cmd.args?.[1]?.includes(placeOf(ONE, 4702).root)) {
        touched.push(ONE);
        throw new Error('one failed');
      }
      if (cmd.args?.[1]?.includes(placeOf(TWO, 4703).root)) {
        touched.push(TWO);
      }

      return origRun(name, cmd);
    };

    await expect(
      autosaveAll({
        store: deps.store,
        provider: deps.provider,
        saved,
        github: async () => ({} as never),
        nowMs: () => NOW,
        machineProjects: deps.machineProjects,
        repoOf: async (id) => `acme/${id}`
      })
    ).rejects.toThrow('one failed');

    expect(touched).toContain(ONE);
    expect(touched).toContain(TWO);

    const missing = await settle(
      { store: deps.store, provider: deps.provider, saved, github: async () => null, nowMs: () => NOW, machineProjects: deps.machineProjects, repoOf: async () => 'acme/other' },
      row.id,
      '99999999-9999-4999-8999-999999999999'
    );
    expect(missing).toBeNull();
  });
});
