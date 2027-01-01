import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PlanState, PlanWay, type PlanRow } from '../../plan-login';
import { AcpId } from './acp-agents';
import {
  clearPlansIfOff,
  memoryPlanOwnerStore,
  NOT_ALONE_PROBLEM,
  PLAN_SPECS,
  planLogins,
  SIGN_IN_TIMEOUT_MS
} from './plan-login';
import type { PlanProc } from './plan-login';

const INVALID_KEY = 'That key does not look valid. Paste the full key from opencode.ai.';
const URL = 'https://opencode.ai/auth';
const KEY = 'sk-person-key-123456';
const BAD_KEY = 'bad key with spaces!!';
const OTHER = { type: 'api', key: 'keep-me' };

type FakeTimer = { fire: () => void; cancelled: boolean; ms: number };

type HarnessOptions = {
  isCloud?: boolean;
  offers?: string[];
  othersWriting?: (userId: string) => boolean;
  hasCommand?: (command: string, env: NodeJS.ProcessEnv) => boolean;
  owner?: ReturnType<typeof memoryPlanOwnerStore>;
  run?: (command: string, args: string[]) => Promise<number>;
};

const dirs: string[] = [];
const temps = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'feega-key-plan-'));
  dirs.push(dir);

  return dir;
};

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const proc = (): PlanProc => ({ onData: () => undefined, onExit: () => undefined, onError: () => undefined, write: () => undefined, kill: () => undefined });

function makeHarness(options: HarnessOptions = {}) {
  const dir = temps();
  const authPath = join(dir, 'opencode', 'auth.json');
  const env = { PATH: '/usr/bin', XDG_DATA_HOME: dir };
  const posted: PlanRow[][] = [];
  const timers: FakeTimer[] = [];
  const runCalls: string[][] = [];
  let spawns = 0;

  const logins = planLogins({
    spawn: () => {
      spawns += 1;

      return proc();
    },
    run: async (command, args) => {
      runCalls.push([command, ...args]);

      return options.run ? options.run(command, args) : 0;
    },
    post: (rows) => posted.push(rows),
    now: () => 1000,
    setTimer: (fn, ms) => {
      const timer: FakeTimer = { fire: fn, cancelled: false, ms };
      timers.push(timer);

      return { cancel: () => (timer.cancelled = true) };
    },
    env: () => env,
    owner: options.owner ?? memoryPlanOwnerStore(),
    othersWriting: options.othersWriting,
    isCloud: options.isCloud ?? true,
    offers: options.offers ?? [AcpId.OpenCode],
    hasCommand: options.hasCommand
  });

  const lastRow = (agent: string): PlanRow | undefined => posted.at(-1)?.find((row) => row.agent === agent);
  const seed = (entries: Record<string, unknown>): void => {
    mkdirSync(join(dir, 'opencode'), { recursive: true });
    writeFileSync(authPath, JSON.stringify(entries));
  };
  const readEntries = (): Record<string, unknown> => JSON.parse(readFileSync(authPath, 'utf8'));

  return { dir, authPath, env, logins, posted, timers, runCalls, lastRow, seed, readEntries, spawns: () => spawns };
}

describe('OpenCode own plan with a key', () => {
  it('is listed as a key sign in with the opencode-ai version install', () => {
    expect(PLAN_SPECS[AcpId.OpenCode]).toMatchObject({
      label: 'OpenCode',
      way: PlanWay.Key,
      install: { command: 'npm', args: ['i', '-g', 'opencode-ai@1.19.6'] }
    });
  });

  it('starts straight to waiting with the sign in page and no spawned process', async () => {
    const h = makeHarness();

    await h.logins.start(AcpId.OpenCode, 'user-alice');

    const row = h.lastRow(AcpId.OpenCode);
    expect(row?.state).toBe(PlanState.Waiting);
    expect(row?.url).toBe(URL);
    expect(row?.way).toBe(PlanWay.Key);
    expect(h.spawns()).toBe(0);
    expect(h.timers[0]?.ms).toBe(SIGN_IN_TIMEOUT_MS);
    expect(h.posted.flat().some((one) => one.agent === AcpId.OpenCode && one.state === PlanState.Opening)).toBe(false);
    expect(existsSync(h.authPath)).toBe(false);
  });

  it('installs opencode-ai@1.19.6 first when the program is missing', async () => {
    const h = makeHarness({ hasCommand: () => false });

    await h.logins.start(AcpId.OpenCode, 'user-alice');

    expect(h.runCalls).toEqual([['npm', 'i', '-g', 'opencode-ai@1.19.6']]);
    expect(h.spawns()).toBe(0);
    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.Waiting);
  });

  it('keeps waiting with a plain problem for a key of the wrong shape', async () => {
    const h = makeHarness();

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, BAD_KEY);

    const row = h.lastRow(AcpId.OpenCode);
    expect(row?.state).toBe(PlanState.Waiting);
    expect(row?.url).toBe(URL);
    expect(row?.problem).toBe(INVALID_KEY);
    expect(existsSync(h.authPath)).toBe(false);
    expect(JSON.stringify(h.posted)).not.toContain(BAD_KEY);
  });

  it('writes the key into the opencode-go entry, keeps the others and signs in without posting it', async () => {
    const h = makeHarness();
    h.seed({ other: OTHER });

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, `  ${KEY}  `);

    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.In);
    expect(h.readEntries()).toEqual({ other: OTHER, 'opencode-go': { type: 'api', key: KEY } });
    expect(JSON.stringify(h.posted)).not.toContain(KEY);
    expect(h.timers[0]?.cancelled).toBe(true);
  });

  it('times out after 15 minutes and cancels back to out', async () => {
    const timed = makeHarness();
    await timed.logins.start(AcpId.OpenCode, 'user-alice');
    timed.timers[0].fire();
    expect(timed.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.Failed);
    expect(timed.lastRow(AcpId.OpenCode)?.problem).toContain('15 minutes');

    const cancelled = makeHarness();
    await cancelled.logins.start(AcpId.OpenCode, 'user-alice');
    cancelled.logins.cancel(AcpId.OpenCode);
    expect(cancelled.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.Out);
    expect(cancelled.timers[0]?.cancelled).toBe(true);
  });

  it('leaves by clearing only the opencode-go entry', async () => {
    const h = makeHarness();
    h.seed({ other: OTHER });
    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, KEY);

    await h.logins.leave(AcpId.OpenCode);

    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.Out);
    expect(h.readEntries()).toEqual({ other: OTHER });
  });

  it('signs out a signed in key when nobody owns it and on another writer', async () => {
    const ownerless = makeHarness({ owner: memoryPlanOwnerStore(null) });
    ownerless.seed({ 'opencode-go': { type: 'api', key: KEY } });
    await ownerless.logins.list();
    expect(ownerless.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.Out);
    expect(ownerless.readEntries()['opencode-go']).toBeUndefined();

    const owned = makeHarness({ owner: memoryPlanOwnerStore('user-alice') });
    await owned.logins.start(AcpId.OpenCode, 'user-alice');
    owned.logins.code(AcpId.OpenCode, KEY);
    expect(await owned.logins.ensureForWriter('user-bob')).toEqual({ ok: true });
    expect(owned.logins.owner()).toBeNull();
    expect(owned.readEntries()['opencode-go']).toBeUndefined();
  });

  it('reads a signed in key in the list when the owner matches', async () => {
    const h = makeHarness({ owner: memoryPlanOwnerStore('user-alice') });
    h.seed({ 'opencode-go': { type: 'api', key: KEY } });

    await h.logins.list();

    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.In);
    expect((h.readEntries()['opencode-go'] as { key?: string }).key).toBe(KEY);
  });

  it('refuses to start while another writer is connected', async () => {
    const h = makeHarness({ othersWriting: (userId) => userId === 'user-alice' });

    await h.logins.start(AcpId.OpenCode, 'user-alice');

    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.Failed);
    expect(h.lastRow(AcpId.OpenCode)?.problem).toBe(NOT_ALONE_PROBLEM);
    expect(h.logins.owner()).toBeNull();
    expect(existsSync(h.authPath)).toBe(false);
  });

  it('clears the key when own plans are switched off on Cloud', async () => {
    const dir = temps();
    const authPath = join(dir, 'opencode', 'auth.json');
    mkdirSync(join(dir, 'opencode'), { recursive: true });
    writeFileSync(authPath, JSON.stringify({ other: OTHER, 'opencode-go': { type: 'api', key: KEY } }));
    const owner = memoryPlanOwnerStore('user-alice');

    const cleared = await clearPlansIfOff({
      isCloud: true,
      enabled: false,
      owner,
      run: async () => 0,
      env: () => ({ PATH: '/usr/bin', XDG_DATA_HOME: dir })
    });

    expect(cleared).toBe(true);
    expect(JSON.parse(readFileSync(authPath, 'utf8'))).toEqual({ other: OTHER });
    expect(owner.read()).toBeNull();
  });

  it('clears the keys when own plans are switched off and the program is gone', async () => {
    const h = makeHarness();
    h.seed({ other: OTHER, 'opencode-go': { type: 'api', key: KEY } });

    await clearPlansIfOff({ isCloud: true, enabled: false, owner: memoryPlanOwnerStore('user-alice'), run: async () => 0, env: () => h.env, hasCommand: () => false });

    expect(h.readEntries()).toEqual({ other: OTHER });
  });

  it('clears the keys for the next person when the program is gone', async () => {
    const h = makeHarness({ owner: memoryPlanOwnerStore('user-alice'), hasCommand: () => false });
    h.seed({ other: OTHER, 'opencode-go': { type: 'api', key: KEY } });

    await h.logins.leaveAll();

    expect(h.readEntries()).toEqual({ other: OTHER });
  });

  it('never reads, writes or clears the OpenCode file on a person computer', async () => {
    const h = makeHarness({ isCloud: false });
    h.seed({ other: OTHER, 'opencode-go': { type: 'api', key: KEY } });
    const before = readFileSync(h.authPath, 'utf8');

    await h.logins.list();
    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, 'sk-new-key-123456');
    await h.logins.leave(AcpId.OpenCode);
    await h.logins.leaveAll();
    const cleared = await clearPlansIfOff({
      isCloud: false,
      enabled: false,
      owner: memoryPlanOwnerStore('user-alice'),
      run: async () => 0,
      env: () => h.env
    });

    expect(cleared).toBe(false);
    expect(readFileSync(h.authPath, 'utf8')).toBe(before);
    expect(h.spawns()).toBe(0);
  });

  it('connects multiple providers, removes one while keeping the other, and never leaks keys', async () => {
    const h = makeHarness();
    const firstKey = 'sk-opencode-first-1234';
    const secondKey = 'sk-anthropic-second-5678';

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, firstKey);
    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.In);

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, secondKey, 'anthropic');

    const row = h.lastRow(AcpId.OpenCode);
    expect(row?.state).toBe(PlanState.In);
    expect(row?.providers?.filter((p) => p.connected).map((p) => p.id)).toEqual(['opencode-go', 'anthropic']);
    expect(JSON.stringify(h.posted)).not.toContain(firstKey);
    expect(JSON.stringify(h.posted)).not.toContain(secondKey);

    await h.logins.leave(AcpId.OpenCode, 'opencode-go');
    const afterLeaveOne = h.lastRow(AcpId.OpenCode);
    expect(afterLeaveOne?.state).toBe(PlanState.In);
    expect(afterLeaveOne?.providers?.filter((p) => p.connected).map((p) => p.id)).toEqual(['anthropic']);
  });

  it('keeps connected on cancel and timeout while adding another provider', async () => {
    const h = makeHarness({ owner: memoryPlanOwnerStore('user-alice') });
    h.seed({ anthropic: { type: 'api', key: KEY } });
    await h.logins.list();

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.cancel(AcpId.OpenCode);
    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.In);
    expect(h.lastRow(AcpId.OpenCode)?.providers?.filter((p) => p.connected).map((p) => p.id)).toEqual(['anthropic']);

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.timers.at(-1)?.fire();
    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.In);
  });

  it('defaults missing provider on plan-code to opencode-go and leaves all on missing provider', async () => {
    const h = makeHarness();
    h.seed({ other: OTHER });

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, KEY);
    expect(h.readEntries()['opencode-go']).toEqual({ type: 'api', key: KEY });

    await h.logins.start(AcpId.OpenCode, 'user-alice');
    h.logins.code(AcpId.OpenCode, 'sk-openrouter-1234', 'openrouter');
    await h.logins.leave(AcpId.OpenCode);
    expect(h.lastRow(AcpId.OpenCode)?.state).toBe(PlanState.Out);
    expect(h.readEntries()).toEqual({ other: OTHER });
  });
});
