import { describe, expect, it, vi } from 'vitest';
import { MachineSize } from '$lib/machine-rates';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { Outcome, Refusal, nameOf, openSandbox, statusOf, type Deps, type OpenInput } from './service';
import { SandboxState } from './states';
import { NoRoom, ProviderKind, RunState } from './provider';
import { fakeProvider } from './testing/fake-provider';
import { freshAutosave, memorySaved } from './autosave';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';
import { HOST_FILE_MISSING, REJOIN_BODY_ENV, REOPEN_FILES_PREFIX, REOPEN_HOST_PREFIX, ReopenHost, parseReopenQuick, reopenQuickScript } from './bootstrap';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };

const input = (over: Partial<OpenInput> = {}): OpenInput => ({
  userId: 'ada',
  orgId: ORG,
  project: { id: PROJECT, name: 'shop', repo: 'acme/shop' },
  sha: 'abc123',
  githubToken: 'ghs_1',
  account: TRUSTED_ACCOUNT,
  allowance: ROOMY_ALLOWANCE,
  ...over
});

function setup() {
  const provider = fakeProvider(NOW);
  const db = fakeDb({}, { unique: UNIQUE });
  const store = sandboxStore(db);
  const closed: string[] = [];
  const started: string[] = [];
  const events: string[] = [];
  const deps: Deps = {
    provider,
    kind: ProviderKind.Agent37,
    store,
    env: READY_ENV,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => (events.push('projectEnv'), {}),
    region: 'fra1',
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async () => null,
      start: async () => {
        const sid = `sid${started.length + 1}`;
        started.push(sid);
        events.push(`shareStart:${sid}`);

        return { sid, url: `https://${sid}.feega.cloud`, expiresAtMs: NOW + 12 * 3_600_000, ended: false };
      },
      touch: async () => undefined,
      close: async (sid) => {
        closed.push(sid);
        events.push(`shareClose:${sid}`);
      },
      hostToken: async ({ sid, expMs }) => `host-${sid}-${expMs}`
    }
  };

  return { deps, provider, store, closed, started, events };
}

async function stoppedMachine(opts: { asleep?: boolean } = {}) {
  const world = setup();
  await openSandbox(world.deps, input());
  const name = nameOf(ORG, PROJECT);
  world.provider.setStage(name, 'ready');
  await statusOf(world.deps, { projectId: PROJECT });
  const row = (await world.store.byProject(PROJECT))!;
  if (opts.asleep) {
    await world.provider.sleep(name);
  } else {
    await world.provider.stop(name);
  }
  await world.store.move(row.id, [row.state], SandboxState.Stopped, { stoppedAtMs: NOW });
  world.provider.calls.length = 0;
  world.events.length = 0;

  return { ...world, name, row: (await world.store.byProject(PROJECT))! };
}

describe('reopen quick script', () => {
  it('parses ok, missing files, missing host and failed host outcomes separately', () => {
    expect(parseReopenQuick(`${REOPEN_FILES_PREFIX}ok\n${REOPEN_HOST_PREFIX}${ReopenHost.Ok}\n`)).toEqual({ filesOk: true, host: ReopenHost.Ok });
    expect(parseReopenQuick(`${REOPEN_FILES_PREFIX}none\n`)).toEqual({ filesOk: false, host: ReopenHost.Failed });
    expect(parseReopenQuick(`${REOPEN_FILES_PREFIX}ok\n${REOPEN_HOST_PREFIX}${ReopenHost.Missing}\n`)).toEqual({ filesOk: true, host: ReopenHost.Missing });
    expect(parseReopenQuick(`${REOPEN_FILES_PREFIX}ok\n${REOPEN_HOST_PREFIX}${ReopenHost.Failed}\n`)).toEqual({ filesOk: true, host: ReopenHost.Failed });
  });

  it('combines files check, wipe, host upgrade and background opencode', () => {
    const script = reopenQuickScript({ slept: false, hostPackage: '/vercel/feega-host-0.9.1.tgz' });

    expect(script).toContain('/vercel/.feega-files');
    expect(script).toContain('rm -f /vercel/.feega-stage /vercel/feega.log /vercel/feega.pid');
    expect(script).toContain(`= ${HOST_FILE_MISSING} ]`);
    expect(script).toContain('opencode-ai@');
    expect(script).toContain('>/dev/null 2>&1 &');
  });

  it('skips host upgrade when hostPackage is null', () => {
    const script = reopenQuickScript({ slept: true, hostPackage: null });

    expect(script).toContain(`${REOPEN_HOST_PREFIX}${ReopenHost.Ok}`);
    expect(script).not.toContain('npm install --prefix /vercel/feegahost');
  });
});

describe('reopening a project in fewer provider calls', () => {
  it('uses one combined run for files check, wipe, host upgrade and opencode on a stopped reopen', async () => {
    const { deps, provider, name } = await stoppedMachine();

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
    const runs = provider.calls.filter((call) => call.op === 'run');
    expect(runs).toHaveLength(3);
    expect(provider.calls.filter((call) => call.op === 'view' && call.name !== name)).toHaveLength(0);
  });

  it('uses one combined run before rejoin and watcher on a sleeping reopen', async () => {
    const { deps, provider, name } = await stoppedMachine({ asleep: true });

    const opened = await openSandbox(deps, input());

    expect(opened).toMatchObject({ outcome: Outcome.Started, state: SandboxState.Starting });
    const runs = provider.calls.filter((call) => call.op === 'run');
    expect(runs).toHaveLength(3);
    expect(provider.calls.filter((call) => call.op === 'view' && call.name !== name)).toHaveLength(0);
  });

  it('starts share, env inputs and saved read alongside machine start', async () => {
    const { deps, provider, events } = await stoppedMachine({ asleep: true });
    let resolveStart!: () => void;
    const origStart = provider.start.bind(provider);
    provider.start = async (n) => {
      events.push('start:begin');
      await new Promise<void>((resolve) => {
        resolveStart = resolve;
      });
      events.push('start:end');

      return origStart(n);
    };
    deps.saved = memorySaved();
    const origGet = deps.saved.get.bind(deps.saved);
    deps.saved.get = async (id) => {
      events.push('saved:get');

      return origGet(id);
    };

    const opening = openSandbox(deps, input());
    await vi.waitFor(() => expect(events).toContain('start:begin'));
    await vi.waitFor(() => expect(events).toContain('shareStart:sid2'));
    expect(events).toContain('projectEnv');
    expect(events).toContain('saved:get');
    resolveStart();

    expect(await opening).toMatchObject({ outcome: Outcome.Started });
  });

  it.each([
    [MachineSize.TwoCpuFourGb, MachineSize.FourCpuSixteenGb],
    [MachineSize.FourCpuSixteenGb, MachineSize.TwoCpuFourGb]
  ])('moves a machine from %s to the %s of the plan, keeps its disk and restarts the editor', async (from, to) => {
    const { deps, provider, store, name, row } = await stoppedMachine({ asleep: true });
    deps.kind = ProviderKind.Agent37;
    await store.patch(row.id, [row.state], { provider: ProviderKind.Agent37, size: from });

    await openSandbox(deps, input({ allowance: { ...input().allowance, size: to } }));

    expect(provider.calls.filter((call) => call.op === 'resize')).toEqual([{ op: 'resize', name, args: to }]);
    expect(provider.calls.some((call) => call.op === 'create')).toBe(false);
    expect((await store.byProject(PROJECT))!.size).toBe(to);
    expect(provider.calls.some((call) => call.op === 'run' && JSON.stringify(call.args).includes(REJOIN_BODY_ENV))).toBe(false);
  });

  it('saves the size of the machine that started when a larger new one is refused', async () => {
    const { deps, provider, store } = await stoppedMachine();
    deps.kind = ProviderKind.Agent37;
    provider.failStart();
    const make = provider.create.bind(provider);
    provider.create = async (spec) => {
      if (spec.size !== MachineSize.TwoCpuFourGb) {
        throw new NoRoom();
      }

      return make(spec);
    };

    const opened = await openSandbox(deps, input({ allowance: { ...input().allowance, size: MachineSize.FourCpuSixteenGb } }));

    expect(opened).toMatchObject({ outcome: Outcome.Started });
    expect((await store.byProject(PROJECT))!.size).toBe(MachineSize.TwoCpuFourGb);
  });

  it('keeps the machine and its old price when the size cannot change', async () => {
    const { deps, provider, store, row } = await stoppedMachine();
    deps.kind = ProviderKind.Agent37;
    await store.patch(row.id, [row.state], { provider: ProviderKind.Agent37 });
    provider.failResize();

    const opened = await openSandbox(deps, input({ allowance: { ...input().allowance, size: MachineSize.FourCpuSixteenGb } }));

    expect(opened).toMatchObject({ outcome: Outcome.Started });
    expect((await store.byProject(PROJECT))!.size).toBe(MachineSize.TwoCpuFourGb);
  });

  it('closes the newly opened share when start fails', async () => {
    const { deps, provider, closed, started } = await stoppedMachine();
    provider.failStart();

    await openSandbox(deps, input());

    expect(started).toContain('sid2');
    expect(closed).toContain('sid2');
  });

  it('closes the newly opened share when files are missing', async () => {
    const { deps, provider, closed, name } = await stoppedMachine();
    provider.stillFetching();

    await openSandbox(deps, input());

    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect(closed).toContain('sid2');
  });

  it('keeps the machine and its unsaved work when the editor upgrade fails', async () => {
    const { deps, provider, closed } = await stoppedMachine();
    provider.answer(REOPEN_HOST_PREFIX, { exitCode: 0, stdout: `${REOPEN_FILES_PREFIX}ok\n${REOPEN_HOST_PREFIX}${ReopenHost.Failed}\n`, stderr: '' });

    await openSandbox(deps, input());

    expect(provider.calls.some((call) => call.op === 'create')).toBe(false);
    expect(closed).not.toContain('sid2');
  });

  it('refuses with unsaved_changes and restores the row when resume fails and no successor is safe', async () => {
    const { deps, provider, store, name, row } = await stoppedMachine();
    provider.failStart();
    for (const suffix of ['-b', '-c', '-d']) {
      await provider.create({ name: `${name}${suffix}`, tags: {}, timeoutMs: 1000, networkPolicy: 'deny-all' });
    }
    deps.saved = memorySaved();
    await deps.saved.put(PROJECT, { orgId: ORG, baseSha: 'abc123', autosave: freshAutosave('tree', 0), ref: 'refs/feega/autosave/shop', lastSha: null, held: [], lastError: null });

    const opened = await openSandbox(deps, input());

    expect(opened).toEqual({ outcome: Outcome.Refused, why: Refusal.UnsavedChanges });
    expect((await store.byProject(PROJECT))!.state).toBe(row.state);
  });

  it('stops the machine and closes the share when web edits cannot be brought', async () => {
    const { deps, provider, closed, name } = await stoppedMachine();
    deps.saved = memorySaved();
    await deps.saved.put(PROJECT, { orgId: ORG, baseSha: 'abc123', autosave: freshAutosave('tree', 0), ref: 'refs/feega/autosave/shop', lastSha: null, held: [], lastError: null, web: { 'src/a.ts': 'sha1' } });
    const works = deps.github;
    deps.github = async () => {
      deps.github = works;
      throw new Error('github down');
    };

    await openSandbox(deps, input());

    expect(provider.boxes.get(name)!.state).toBe(RunState.Stopped);
    expect(closed).toContain('sid2');
    expect(provider.calls.some((call) => call.op === 'create')).toBe(true);
  });

  it('logs sandbox_reopen_times with milliseconds and without names or secrets', async () => {
    const { deps } = await stoppedMachine({ asleep: true });
    deps.projectEnv = async () => ({ SECRET_KEY: 'super_secret_value' });
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    try {
      await openSandbox(deps, input({ userId: 'ada-person' }));
      const line = log.mock.calls.map((args) => String(args[0])).find((text) => text.includes('sandbox_reopen_times'));
      expect(line).toBeDefined();
      const payload = JSON.parse(line!);
      expect(payload).toMatchObject({ event: 'sandbox_reopen_times', slept: true, ok: true });
      expect(typeof payload.totalMs).toBe('number');
      expect(line).not.toContain('ada-person');
      expect(line).not.toContain('super_secret_value');
      expect(line).not.toContain('ghs_1');
    } finally {
      log.mockRestore();
    }
  });
});

describe('the answer that says the editor is ready', () => {
  it('leaves before the timing is written down', async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    world.provider.setStage(nameOf(ORG, PROJECT), 'ready');
    const held: (() => Promise<void>)[] = [];
    const ran = vi.spyOn(world.provider, 'run');

    const status = await statusOf({ ...world.deps, later: async (work) => void held.push(work) }, { projectId: PROJECT });

    expect(status.state).toBe(SandboxState.Running);
    expect(held).toHaveLength(1);
    const answered = ran.mock.calls.length;
    await held[0]();
    expect(ran.mock.calls.length).toBeGreaterThan(answered);
  });

  it('reads the app and the progress together while it opens', async () => {
    const world = setup();
    await openSandbox(world.deps, input());
    const run = world.provider.run.bind(world.provider);
    let open = 0;
    let most = 0;
    vi.spyOn(world.provider, 'run').mockImplementation(async (...args) => {
      open += 1;
      most = Math.max(most, open);
      await new Promise((resolve) => setTimeout(resolve, 1));
      open -= 1;

      return run(...args);
    });

    await statusOf(world.deps, { projectId: PROJECT });

    expect(most).toBe(2);
  });
});
