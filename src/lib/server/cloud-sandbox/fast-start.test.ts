import { statSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { CREDENTIAL_BODY_ENV, CREDENTIAL_FILE, bootstrapScript, credentialWriteLines } from './bootstrap';
import { sandboxStore } from './ledger-db';
import { ProviderKind, RunState, type Command } from './provider';
import { Outcome, nameOf, openSandbox, type Deps, type OpenInput } from './service';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { realBox } from './testing/real-box';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const MODE_600 = 0o600;
const MODE_MASK = 0o777;
const STEP_KEYS = [
  'claimMs',
  'startingPointMs',
  'shareMs',
  'machineMs',
  'storeMoveMs',
  'bookMs',
  'credentialTokenMs',
  'credentialWriteMs',
  'envMs',
  'archiveLinkMs',
  'bootCommandMs',
  'totalMs'
] as const;

const input = (over: Partial<OpenInput> = {}): OpenInput => ({
  userId: 'ada-person',
  orgId: ORG,
  project: { id: PROJECT, name: 'shop', repo: 'acme/shop' },
  sha: 'abc123',
  githubToken: 'ghs_secret_1',
  account: TRUSTED_ACCOUNT,
  allowance: ROOMY_ALLOWANCE,
  ...over
});

function setup(kind: ProviderKind = ProviderKind.Vercel) {
  const provider = fakeProvider(NOW);
  const db = fakeDb({}, { unique: UNIQUE });
  const store = sandboxStore(db);
  const started: string[] = [];
  const closed: string[] = [];
  const deps: Deps = {
    provider,
    kind,
    store,
    env: READY_ENV,
    nowMs: () => NOW,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({ APP_SECRET: 'super_secret_env' }),
    region: 'fra1',
    credential: async (row) => ({ token: `fmc_${row.id}_secret`, expiresAtMs: NOW + 1_200_000 }),
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async () => null,
      start: async () => {
        const sid = `sid${started.length + 1}`;
        started.push(sid);

        return { sid, url: `https://${sid}.feega.cloud`, expiresAtMs: NOW + 12 * 3_600_000, ended: false };
      },
      touch: async () => undefined,
      close: async (sid) => {
        closed.push(sid);
      },
      closed: async () => false,
      hostUp: async () => true,
      hostToken: async ({ sid, expMs }) => `host-${sid}-${expMs}`
    }
  };

  return { deps, provider, store, started, closed };
}

function stepLine(log: ReturnType<typeof vi.spyOn>) {
  const raw = log.mock.calls.map((args) => String(args[0])).find((text) => text.includes('sandbox_open_steps'));
  expect(raw).toBeDefined();

  return { raw: raw!, payload: JSON.parse(raw!) as Record<string, unknown> };
}

describe('fast start', () => {
  it('writes the credential in the boot command with no separate write or chmod call', async () => {
    const { deps, provider } = setup();

    const result = await openSandbox(deps, input());

    expect(result.outcome).toBe(Outcome.Started);
    expect(provider.calls.filter((call) => call.op === 'write' && call.args === CREDENTIAL_FILE)).toHaveLength(0);
    expect(provider.calls.filter((call) => call.op === 'create')).toHaveLength(1);
    const runs = provider.calls.filter((call) => call.op === 'run').map((call) => call.args as Command);
    expect(runs.length).toBeGreaterThanOrEqual(1);
    const boot = runs[0];
    expect(boot.env?.[CREDENTIAL_BODY_ENV]).toBeDefined();
    expect(JSON.parse(boot.env![CREDENTIAL_BODY_ENV]).token).toContain('fmc_');
    expect((boot.args ?? []).join(' ')).not.toContain('fmc_');
    expect((boot.args ?? []).join(' ')).toContain(CREDENTIAL_FILE);
    expect((boot.args ?? []).join(' ')).toContain(`unset ${CREDENTIAL_BODY_ENV}`);
    expect((boot.args ?? []).join(' ')).not.toContain('chmod 600 /vercel/.feega-credential\n');
    const mutating = provider.calls.filter((call) => ['create', 'write', 'run'].includes(call.op));
    expect(mutating.map((call) => call.op)).toEqual(['create', 'run', 'run']);
  });

  it('logs sandbox_open_steps for create with numbers only and no secrets or names', async () => {
    const { deps } = setup();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    try {
      await openSandbox(deps, input());
      const { raw, payload } = stepLine(log);

      expect(payload.event).toBe('sandbox_open_steps');
      expect(payload.path).toBe('create');
      for (const key of STEP_KEYS) {
        expect(typeof payload[key]).toBe('number');
        expect(payload[key] as number).toBeGreaterThanOrEqual(0);
      }
      expect(payload.credentialWriteMs).toBe(0);
      expect(raw).not.toContain('ada-person');
      expect(raw).not.toContain('super_secret_env');
      expect(raw).not.toContain('ghs_secret_1');
      expect(raw).not.toContain('fmc_');
      expect(raw).not.toContain(CREDENTIAL_FILE);
      expect(raw).not.toContain(ORG);
      expect(raw).not.toContain(PROJECT);
    } finally {
      log.mockRestore();
    }
  });

  it('logs sandbox_open_steps for adopt', async () => {
    const { deps, provider } = setup(ProviderKind.Agent37);
    const spareName = 'spare-fast1';
    const spareRow = { name: spareName, template: 'tpl#feega@0.5.9', region: 'fra1', state: 'ready', createdAtMs: NOW - 1000, claimedAtMs: null, projectId: null };
    deps.spares = {
      claim: async () => spareRow,
      add: async () => undefined,
      mark: async () => undefined,
      drop: async () => undefined,
      list: async () => [spareRow],
      stale: async () => []
    } as never;
    provider.boxes.set(spareName, {
      state: RunState.Running,
      deadlineMs: NOW + 60_000,
      tags: { app: 'feega-spare' },
      policy: {},
      sessionSeq: 1,
      files: new Map(),
      stage: null,
      app: null,
      changes: 0,
      createdAtMs: NOW - 1000,
      asleep: false
    });
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    try {
      const result = await openSandbox(deps, input());
      expect(result.outcome).toBe(Outcome.Started);
      const { payload } = stepLine(log);
      expect(payload.event).toBe('sandbox_open_steps');
      expect(payload.path).toBe('adopt');
      for (const key of STEP_KEYS) {
        expect(typeof payload[key]).toBe('number');
      }
    } finally {
      log.mockRestore();
    }
  });

  it('runs share, env inputs, credential token, and archive link while machine is being created', async () => {
    const { deps, provider } = setup(ProviderKind.Agent37);
    let releaseMachine: (() => void) | null = null;
    const machineGate = new Promise<void>((resolve) => {
      releaseMachine = resolve;
    });
    const seen: string[] = [];
    const baseCreate = provider.create.bind(provider);
    provider.create = async (spec) => {
      seen.push('machine:start');
      await machineGate;
      seen.push('machine:end');

      return baseCreate(spec);
    };
    const baseStart = deps.shares.start.bind(deps.shares);
    deps.shares.start = async (request, nowMs) => {
      seen.push('share');

      return baseStart(request, nowMs);
    };
    deps.projectEnv = async () => {
      seen.push('env');

      return {};
    };
    deps.credential = async (row) => {
      seen.push('cred');

      return { token: `fmc_${row.id}`, expiresAtMs: NOW + 1_200_000 };
    };
    deps.archive = {
      url: 'https://oh.feega.app/archive',
      deltaUrl: 'https://oh.feega.app/delta',
      issue: async () => {
        seen.push('archive');

        return 'tkt_AbC-123_xxxxxxxxxxxxxxxxxxxxxxxx';
      }
    };

    const opening = openSandbox(deps, input());
    await vi.waitFor(() => {
      expect(seen).toContain('machine:start');
      expect(seen).toContain('share');
      expect(seen).toContain('env');
      expect(seen).toContain('cred');
      expect(seen).toContain('archive');
    });
    expect(seen).not.toContain('machine:end');
    releaseMachine!();

    const result = await opening;
    expect(result.outcome).toBe(Outcome.Started);
  });

  it('stops the created machine when a parallel preparation fails', async () => {
    const cases: { label: string; breakDep: (deps: Deps) => void }[] = [
      {
        label: 'share',
        breakDep: (deps) => {
          deps.shares.start = async () => {
            throw new Error('share down');
          };
        }
      },
      {
        label: 'env',
        breakDep: (deps) => {
          deps.projectEnv = async () => {
            throw new Error('env down');
          };
        }
      },
      {
        label: 'credential',
        breakDep: (deps) => {
          deps.credential = async () => {
            throw new Error('cred down');
          };
        }
      },
      {
        label: 'archive',
        breakDep: (deps) => {
          deps.archive = {
            url: 'https://oh.feega.app/archive',
            deltaUrl: 'https://oh.feega.app/delta',
            issue: async () => {
              throw new Error('archive down');
            }
          };
        }
      }
    ];

    for (const one of cases) {
      const { deps, provider } = setup(ProviderKind.Agent37);
      const baseCreate = provider.create.bind(provider);
      provider.create = async (spec) => {
        await new Promise((resolve) => setTimeout(resolve, 10));

        return baseCreate(spec);
      };
      one.breakDep(deps);

      await expect(openSandbox(deps, input()), one.label).rejects.toThrow();
      const box = provider.boxes.get(nameOf(ORG, PROJECT));
      expect(box?.state, one.label).not.toBe(RunState.Running);
    }
  });

  it('never runs the boot command before the row is moved to Installing', async () => {
    const { deps, provider, store } = setup();
    const order: string[] = [];
    const baseMove = store.move.bind(store);
    store.move = async (id, from, to, patch) => {
      if (to === SandboxState.Installing) {
        order.push('move:installing');
      }

      return baseMove(id, from, to, patch);
    };
    const baseRun = provider.run.bind(provider);
    provider.run = async (name, command) => {
      if ((command.args ?? []).join(' ').includes('boot:')) {
        order.push('boot');
      }

      return baseRun(name, command);
    };

    await openSandbox(deps, input());

    expect(order.indexOf('move:installing')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('boot')).toBeGreaterThan(order.indexOf('move:installing'));
  });

  it('does not wait for watchSettling before returning', async () => {
    const { deps, provider } = setup();
    let releaseWatcher: (() => void) | null = null;
    const baseRun = provider.run.bind(provider);
    provider.run = async (name, command) => {
      if ((command.args ?? []).join(' ').includes('.feega-settle.sh')) {
        await new Promise<void>((resolve) => {
          releaseWatcher = resolve;
        });
      }

      return baseRun(name, command);
    };

    const result = await openSandbox(deps, input());

    expect(result.outcome).toBe(Outcome.Started);
    expect(releaseWatcher).not.toBeNull();
    releaseWatcher!();
  });

  it('writes the credential on wake inside the same command and logs sandbox_open_steps', async () => {
    const { deps, provider, store } = setup(ProviderKind.Agent37);
    const name = nameOf(ORG, PROJECT);
    await store.insert(
      { orgId: ORG, projectId: PROJECT, provider: ProviderKind.Agent37, providerName: name, region: 'fra1', repo: 'acme/shop', shareSessionId: 'old-sid', hostVersion: 'feega@0.5.9', createdBy: 'ada-person', baseSha: 'abc123' },
      NOW - 10_000
    );
    const row = (await store.byProject(PROJECT))!;
    await store.move(row.id, [SandboxState.Creating], SandboxState.Stopped, { stoppedAtMs: NOW - 5_000 });
    provider.boxes.set(name, {
      state: RunState.Stopped,
      deadlineMs: NOW + 60_000,
      tags: {},
      policy: {},
      sessionSeq: 1,
      files: new Map(),
      stage: null,
      app: null,
      changes: 0,
      createdAtMs: NOW - 10_000,
      asleep: true
    });
    let releaseWatcher: (() => void) | null = null;
    const baseRun = provider.run.bind(provider);
    provider.run = async (target, command) => {
      if ((command.args ?? []).join(' ').includes('.feega-settle.sh')) {
        await new Promise<void>((resolve) => {
          releaseWatcher = resolve;
        });
      }

      return baseRun(target, command);
    };
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    try {
      const result = await openSandbox(deps, input());
      expect(result.outcome).toBe(Outcome.Started);
      expect(provider.calls.filter((call) => call.op === 'write' && call.args === CREDENTIAL_FILE)).toHaveLength(0);
      const credRun = provider.calls
        .filter((call) => call.op === 'run')
        .map((call) => call.args as Command)
        .find((cmd) => Boolean(cmd.env?.[CREDENTIAL_BODY_ENV]));
      expect(credRun).toBeDefined();
      expect((credRun!.args ?? []).join(' ')).not.toContain('fmc_');
      expect((credRun!.args ?? []).join(' ')).toContain(`unset ${CREDENTIAL_BODY_ENV}`);
      expect(releaseWatcher).not.toBeNull();
      releaseWatcher!();

      const { raw, payload } = stepLine(log);
      expect(payload.event).toBe('sandbox_open_steps');
      expect(payload.path).toBe('wake');
      for (const key of STEP_KEYS) {
        expect(typeof payload[key]).toBe('number');
      }
      expect(raw).not.toContain('ada-person');
      expect(raw).not.toContain('fmc_');
    } finally {
      log.mockRestore();
    }
  });

  it('real-box: writes credential file with mode 600 and removes token from host env', async () => {
    const box = realBox();
    const secret = JSON.stringify({ token: 'fmc_real_box_secret', expires_at: 1_900_000_000 });
    const credPath = join(box.app, '..', '.feega-credential');
    process.env[CREDENTIAL_BODY_ENV] = secret;

    try {
      const out = await box.run([...credentialWriteLines(), `echo "TOKEN_IN_ENV=\${${CREDENTIAL_BODY_ENV}:-absent}"`].join('\n'));
      expect(out.trim()).toBe('TOKEN_IN_ENV=absent');
      expect(readFileSync(credPath, 'utf8')).toBe(secret);
      expect(statSync(credPath).mode & MODE_MASK).toBe(MODE_600);

      const script = bootstrapScript({ repo: 'acme/shop', sha: 'abc123', hostPackage: 'feega@0.5.9' });
      const lines = script.split('\n');
      const unsetAt = lines.findIndex((line) => line.includes(`unset ${CREDENTIAL_BODY_ENV}`));
      const forkAt = lines.findIndex((line) => line.includes('HOST_JOB=$!'));
      expect(unsetAt).toBeGreaterThanOrEqual(0);
      expect(unsetAt).toBeLessThan(forkAt);
    } finally {
      delete process.env[CREDENTIAL_BODY_ENV];
      box.discard();
    }
  });
});
