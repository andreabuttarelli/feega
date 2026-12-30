import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { PlanState, PlanWay, type PlanRow } from '../../plan-login';
import type { AgentEnv } from '../agents';
import { AcpId, acpAgents, offered } from './acp-agents';
import {
  cleanEnv,
  clearPlansIfOff,
  filePlanOwnerStore,
  INSTALL_TIMEOUT_MS,
  memoryPlanOwnerStore,
  NOT_ALONE_PROBLEM,
  PLAN_SPECS,
  planLogins,
  readSignIn,
  SIGN_IN_TIMEOUT_MS,
  SIGN_OUT_REFUSED_REASON,
  systemRun,
  type PlanProc, type PlanRun
} from './plan-login';

type FakeProc = PlanProc & {
  emitData: (chunk: string) => void;
  emitExit: (code: number | null) => void;
  emitError: () => void;
  written: string[];
  killed: number;
};

type FakeTimer = {
  fire: () => void;
  cancelled: boolean;
  ms: number;
};

function makeProc(): FakeProc {
  const dataListeners: ((chunk: string) => void)[] = [];
  const exitListeners: ((code: number | null) => void)[] = [];
  const errorListeners: (() => void)[] = [];
  const written: string[] = [];
  let killed = 0;

  return {
    onData: (listener) => dataListeners.push(listener),
    onExit: (listener) => exitListeners.push(listener),
    onError: (listener) => errorListeners.push(listener),
    write: (text) => written.push(text),
    kill: () => {
      killed += 1;
    },
    emitData: (chunk) => dataListeners.forEach((fn) => fn(chunk)),
    emitExit: (code) => exitListeners.forEach((fn) => fn(code)),
    emitError: () => errorListeners.forEach((fn) => fn()),
    written,
    get killed() {
      return killed;
    }
  };
}

function makeHarness(statusCode = 1) {
  const procs: FakeProc[] = [];
  const posted: PlanRow[][] = [];
  const timers: FakeTimer[] = [];
  const runCalls: string[][] = [];
  let currentStatus = statusCode;
  let clock = 1000;

  const logins = planLogins({
    spawn: () => {
      const proc = makeProc();
      procs.push(proc);

      return proc;
    },
    run: async (command, args) => {
      runCalls.push([command, ...args]);

      return currentStatus;
    },
    post: (rows) => posted.push(rows),
    now: () => clock,
    setTimer: (fn, ms) => {
      const timer: FakeTimer = { fire: fn, cancelled: false, ms };
      timers.push(timer);

      return {
        cancel: () => {
          timer.cancelled = true;
        }
      };
    },
    env: () => ({
      PATH: '/usr/bin',
      ANTHROPIC_API_KEY: 'sk-ant',
      OPENAI_API_KEY: 'sk-oai',
      GEMINI_API_KEY: 'gem',
      GOOGLE_API_KEY: 'goog',
      CLAUDE_CODE_USE_BEDROCK: '1',
      FEEGA_TOKEN: 'secret',
      SSH_CONNECTION: '1.2.3.4 22 5.6.7.8 22'
    })
  });

  const lastRow = (agent: string): PlanRow | undefined => posted.at(-1)?.find((row) => row.agent === agent);

  return {
    logins,
    procs,
    posted,
    timers,
    runCalls,
    lastRow,
    setStatus: (code: number) => {
      currentStatus = code;
    },
    advance: (ms: number) => {
      clock += ms;
    }
  };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('plan-login parser', () => {
  it('reads Claude sign-in URL split across chunks', async () => {
    const harness = makeHarness();

    await harness.logins.start(AcpId.Claude);
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Opening);

    harness.procs[0].emitData('\u001b[1mOpening browser to sign in…\u001b[0m\nIf the browser didn\'t open, visit:\nhttps://claude.ai/oa');
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Opening);

    harness.procs[0].emitData('uth/authorize?z-XXXX\nPaste code here if prompted > ');
    const row = harness.lastRow(AcpId.Claude);

    expect(row?.state).toBe(PlanState.Waiting);
    expect(row?.url).toBe('https://claude.ai/oauth/authorize?z-XXXX');
    expect(row?.code).toBeNull();
  });

  it('reads Codex URL and device code split across chunks', async () => {
    const harness = makeHarness();

    await harness.logins.start(AcpId.Codex);

    harness.procs[0].emitData('1. Open this link in your browser and sign in to your account\n   \u001b[36mhttps://auth.openai.com/codex/device\u001b[0m\n');
    expect(harness.lastRow(AcpId.Codex)?.state).toBe(PlanState.Opening);

    harness.procs[0].emitData('\n2. Enter this one-time code (expires in 15 minutes)\n   ABCD-EFGHI');
    const row = harness.lastRow(AcpId.Codex);

    expect(row?.state).toBe(PlanState.Waiting);
    expect(row?.url).toBe('https://auth.openai.com/codex/device');
    expect(row?.code).toBe('ABCD-EFGHI');
  });

  it('ignores disallowed hosts and non-https URLs', () => {
    const spec = PLAN_SPECS[AcpId.Claude]!;
    const evil = readSignIn('Visit https://evil-claude.ai/oauth\n', spec);
    const spoofed = readSignIn('Visit https://claude.ai.evil.com/oauth\n', spec);
    const insecure = readSignIn('Visit http://claude.ai/oauth\n', spec);
    const valid = readSignIn('Visit https://platform.claude.com/login\n', spec);

    expect(evil.url).toBeNull();
    expect(spoofed.url).toBeNull();
    expect(insecure.url).toBeNull();
    expect(valid.url).toBe('https://platform.claude.com/login');
  });
});

describe('plan-login code handling', () => {
  it('refuses invalid pasted codes without posting them', async () => {
    const harness = makeHarness();
    const badCode = 'bad code with spaces!!';

    await harness.logins.start(AcpId.Claude);
    harness.procs[0].emitData('https://claude.ai/oauth/authorize?z-XXXX\n');
    harness.logins.code(AcpId.Claude, badCode);

    expect(harness.procs[0].written).toEqual([]);
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Waiting);
    expect(JSON.stringify(harness.posted)).not.toContain(badCode);
  });

  it('writes valid trimmed code and never posts it', async () => {
    const harness = makeHarness();
    const secretCode = 'AbCdEf_12345#xyz';

    await harness.logins.start(AcpId.Claude);
    harness.procs[0].emitData('https://claude.ai/oauth/authorize?z-XXXX\n');
    harness.logins.code(AcpId.Claude, `  ${secretCode}  `);

    expect(harness.procs[0].written).toEqual([`${secretCode}\n`]);
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Checking);
    expect(JSON.stringify(harness.posted)).not.toContain(secretCode);
  });

  it('does not leak raw program output on failure', async () => {
    const harness = makeHarness(1);
    const rawSecret = 'RAW_TOKEN_LEAK_12345';

    await harness.logins.start(AcpId.Claude);
    harness.procs[0].emitData(`${rawSecret}\n`);
    harness.procs[0].emitExit(1);
    await flush();

    const row = harness.lastRow(AcpId.Claude);
    expect(row?.state).toBe(PlanState.Failed);
    expect(JSON.stringify(harness.posted)).not.toContain(rawSecret);
  });
});

describe('plan-login lifecycle', () => {
  it('kills previous process when restarted', async () => {
    const harness = makeHarness();

    await harness.logins.start(AcpId.Claude);
    await harness.logins.start(AcpId.Claude);

    expect(harness.procs).toHaveLength(2);
    expect(harness.procs[0].killed).toBe(1);
    expect(harness.timers[0].cancelled).toBe(true);

    harness.procs[0].emitData('https://claude.ai/oauth/stale\n');
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Opening);
  });

  it('fails after the 15-minute timeout', async () => {
    const harness = makeHarness();

    await harness.logins.start(AcpId.Codex);
    expect(harness.timers[0].ms).toBe(SIGN_IN_TIMEOUT_MS);

    harness.advance(SIGN_IN_TIMEOUT_MS);
    harness.timers[0].fire();

    expect(harness.procs[0].killed).toBe(1);
    expect(harness.lastRow(AcpId.Codex)?.state).toBe(PlanState.Failed);
  });

  it('marks agent as In when status command exits 0', async () => {
    const harness = makeHarness(0);

    await harness.logins.start(AcpId.Codex);
    harness.procs[0].emitExit(0);
    await flush();

    expect(harness.lastRow(AcpId.Codex)?.state).toBe(PlanState.In);
  });

  it('brings a Failed row back to Out when cancelled', async () => {
    const harness = makeHarness(1);

    await harness.logins.start(AcpId.Claude);
    harness.procs[0].emitExit(1);
    await flush();

    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Failed);

    harness.logins.cancel(AcpId.Claude);

    const row = harness.lastRow(AcpId.Claude);
    expect(row?.state).toBe(PlanState.Out);
    expect(row?.problem).toBeNull();
  });

  it('cleans sensitive env vars and keeps SSH_CONNECTION', () => {
    const cleaned = cleanEnv({
      PATH: '/usr/bin',
      ANTHROPIC_API_KEY: 'sk-ant',
      ANTHROPIC_BASE_URL: 'https://example.com',
      OPENAI_API_KEY: 'sk-oai',
      GEMINI_API_KEY: 'gem',
      GOOGLE_API_KEY: 'goog',
      CLAUDE_CODE_OAUTH_TOKEN: 'tok',
      FEEGA_CLOUD_PROJECT: 'proj',
      SSH_CONNECTION: '1.2.3.4 22 5.6.7.8 22'
    });

    expect(cleaned.ANTHROPIC_API_KEY).toBeUndefined();
    expect(cleaned.ANTHROPIC_BASE_URL).toBeUndefined();
    expect(cleaned.OPENAI_API_KEY).toBeUndefined();
    expect(cleaned.GEMINI_API_KEY).toBeUndefined();
    expect(cleaned.GOOGLE_API_KEY).toBeUndefined();
    expect(cleaned.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(cleaned.FEEGA_CLOUD_PROJECT).toBeUndefined();
    expect(cleaned.BROWSER).toBe('/bin/true');
    expect(cleaned.SSH_CONNECTION).toBe('1.2.3.4 22 5.6.7.8 22');
    expect(cleaned.PATH).toBe('/usr/bin');
  });

  it('drops names listed in FEEGA_APP_ENV_NAMES while keeping protected keys', () => {
    const cleaned = cleanEnv({
      PATH: '/usr/bin',
      HOME: '/home/u',
      USER: 'u',
      SHELL: '/bin/sh',
      LANG: 'en_US.UTF-8',
      TMPDIR: '/tmp',
      FEEGA_APP_ENV_NAMES: 'DATABASE_URL, STRIPE_KEY, PATH, HOME, USER, SHELL, LANG, TMPDIR',
      DATABASE_URL: 'postgres://secret',
      STRIPE_KEY: 'sk_live_123',
      KEEP_ME: 'yes'
    });

    expect(cleaned.FEEGA_APP_ENV_NAMES).toBeUndefined();
    expect(cleaned.DATABASE_URL).toBeUndefined();
    expect(cleaned.STRIPE_KEY).toBeUndefined();
    expect(cleaned.PATH).toBe('/usr/bin');
    expect(cleaned.HOME).toBe('/home/u');
    expect(cleaned.USER).toBe('u');
    expect(cleaned.SHELL).toBe('/bin/sh');
    expect(cleaned.LANG).toBe('en_US.UTF-8');
    expect(cleaned.TMPDIR).toBe('/tmp');
    expect(cleaned.KEEP_ME).toBe('yes');
  });
});

describe('offered rule with ownPlans', () => {
  const baseEnv = (extra: Partial<AgentEnv> = {}): AgentEnv => ({
    path: ['/bin'],
    home: '/h',
    exists: () => true,
    appName: '',
    extensions: [],
    feega: true,
    onlyFeega: true,
    ...extra
  });

  it('offers Feega and agents in ownPlans when onlyFeega is true', () => {
    const env = baseEnv({ ownPlans: [AcpId.Claude] });

    expect(offered(env, AcpId.Feega)).toBe(true);
    expect(offered(env, AcpId.Claude)).toBe(true);
    expect(offered(env, AcpId.Codex)).toBe(false);

    const list = acpAgents(env);
    expect(list.find((a) => a.id === AcpId.Feega)?.installed).toBe(true);
    expect(list.find((a) => a.id === AcpId.Claude)?.installed).toBe(true);
    expect(list.find((a) => a.id === AcpId.Codex)?.installed).toBe(false);
  });

  it('offers all agents when onlyFeega is false', () => {
    const env = baseEnv({ onlyFeega: false });

    expect(offered(env, AcpId.Codex)).toBe(true);
  });
});

function makePersonHarness(options: {
  owner?: ReturnType<typeof memoryPlanOwnerStore>;
  othersWriting?: (userId: string) => boolean;
  isCloud?: boolean;
  offers?: string[];
  endAgents?: (agents: string[]) => Promise<void>;
  hasCommand?: (command: string, env: NodeJS.ProcessEnv) => boolean;
  run?: PlanRun;
} = {}) {
  const procs: FakeProc[] = [];
  const posted: PlanRow[][] = [];
  const timers: FakeTimer[] = [];
  const runCalls: string[][] = [];
  const owner = options.owner ?? memoryPlanOwnerStore();
  let spawnCount = 0;

  const logins = planLogins({
    spawn: () => {
      spawnCount += 1;
      const proc = makeProc();
      procs.push(proc);

      return proc;
    },
    run: async (command, args, env, limits) => {
      runCalls.push([command, ...args]);

      if (options.run) {
        return options.run(command, args, env, limits);
      }

      return 0;
    },
    endAgents: options.endAgents,
    offers: options.offers,
    post: (rows) => posted.push(rows),
    now: () => 1000,
    setTimer: (fn, ms) => {
      const timer: FakeTimer = { fire: fn, cancelled: false, ms };
      timers.push(timer);

      return {
        cancel: () => {
          timer.cancelled = true;
        }
      };
    },
    env: () => ({ PATH: '/usr/bin' }),
    owner,
    othersWriting: options.othersWriting,
    isCloud: options.isCloud,
    hasCommand: options.hasCommand
  });

  const lastRow = (agent: string): PlanRow | undefined => posted.at(-1)?.find((row) => row.agent === agent);

  return {
    logins,
    procs,
    posted,
    timers,
    runCalls,
    owner,
    lastRow,
    spawns: () => spawnCount
  };
}

describe('plan ownership and lifecycle rules', () => {
  it('remembers the starter userId in a file and survives host restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-plan-owner-'));
    const ownerFile = join(dir, 'plan-owner.json');

    try {
      const firstStore = filePlanOwnerStore(ownerFile);
      const first = makePersonHarness({ owner: firstStore });

      await first.logins.start(AcpId.Claude, 'user-alice');
      first.procs[0].emitData('https://claude.ai/oauth/authorize?z-123\n');
      first.logins.code(AcpId.Claude, 'SECRET_CODE_VALUE');

      const raw = readFileSync(ownerFile, 'utf8');
      expect(JSON.parse(raw)).toEqual({ userId: 'user-alice' });
      expect(raw).not.toContain('SECRET_CODE_VALUE');

      const restartedStore = filePlanOwnerStore(ownerFile);
      const restarted = makePersonHarness({ owner: restartedStore });

      expect(restarted.logins.owner()).toBe('user-alice');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('signs out every plan before another writer message is handled and retries on failure', async () => {
    const events: string[] = [];
    let failLogout = true;
    const owner = memoryPlanOwnerStore('user-alice');
    const harness = makePersonHarness({
      owner,
      run: async (command, args) => {
        if (args.includes('logout')) {
          events.push(`logout:${command}:${failLogout ? 'fail' : 'ok'}`);

          return failLogout ? 1 : 0;
        }

        return 0;
      }
    });

    const firstAttempt = await harness.logins.ensureForWriter('user-bob');
    expect(firstAttempt).toEqual({ ok: false, reason: SIGN_OUT_REFUSED_REASON });
    expect(owner.read()).toBe('user-alice');

    failLogout = false;
    const secondAttempt = await harness.logins.ensureForWriter('user-bob');
    events.push('handle:bob-message');

    expect(secondAttempt).toEqual({ ok: true });
    expect(owner.read()).toBeNull();
    expect(events.indexOf('logout:claude:ok')).toBeLessThan(events.indexOf('handle:bob-message'));
    expect(events.indexOf('logout:codex:ok')).toBeLessThan(events.indexOf('handle:bob-message'));
    expect(events.indexOf('logout:agy:ok')).toBeLessThan(events.indexOf('handle:bob-message'));
  });

  it('shows and starts only the programs that are switched on, and still signs out the others', async () => {
    const harness = makePersonHarness({ owner: memoryPlanOwnerStore('user-alice'), offers: ['codex'] });

    expect((await harness.logins.list()).map((row) => row.agent)).toEqual(['codex']);

    await harness.logins.start('claude', 'user-alice');
    expect(harness.procs).toHaveLength(0);

    await harness.logins.ensureForWriter('user-bob');
    expect(harness.runCalls).toContainEqual(['claude', 'auth', 'logout']);
  });

  it('closes running agents before any sign-out, so none can write its login back', async () => {
    const events: string[] = [];
    const harness = makePersonHarness({
      owner: memoryPlanOwnerStore('user-alice'),
      endAgents: async () => void events.push('agents closed'),
      run: async (command) => (events.push(command), 0)
    });

    await harness.logins.ensureForWriter('user-bob');

    expect(events[0]).toBe('agents closed');
    expect(events.filter((event) => event === 'agents closed')).toHaveLength(1);
  });

  it('does not block a colleague when a program refuses to sign out because nobody was signed in', async () => {
    const harness = makePersonHarness({ owner: memoryPlanOwnerStore('user-alice'), run: async () => 1 });

    expect(await harness.logins.ensureForWriter('user-bob')).toEqual({ ok: true });
  });

  it('signs out a signed-in plan when no owner is on file', async () => {
    const owner = memoryPlanOwnerStore(null);
    const harness = makePersonHarness({
      owner,
      run: async (_command, args) => {
        if (args.includes('status') || args.includes('--status')) {
          return 0;
        }

        if (args.includes('logout')) {
          return 0;
        }

        return 1;
      }
    });

    await harness.logins.list();

    expect(harness.runCalls).toContainEqual(['claude', 'auth', 'logout']);
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Out);
  });

  it('refuses PlanStart while another writer is connected', async () => {
    const harness = makePersonHarness({
      othersWriting: (userId) => userId === 'user-alice'
    });

    await harness.logins.start(AcpId.Claude, 'user-alice');

    expect(harness.spawns()).toBe(0);
    expect(harness.owner.read()).toBeNull();
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Failed);
    expect(harness.lastRow(AcpId.Claude)?.problem).toBe(NOT_ALONE_PROBLEM);
  });

  it('signs out everything once and deletes owner file on Cloud when flag is off', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'feega-plan-clear-'));
    const ownerFile = join(dir, 'plan-owner.json');
    const calls: string[][] = [];

    try {
      const owner = filePlanOwnerStore(ownerFile);
      owner.write('user-alice');

      const cleared = await clearPlansIfOff({
        isCloud: true,
        enabled: false,
        owner,
        run: async (command, args) => {
          calls.push([command, ...args]);

          return 0;
        },
        env: () => ({ PATH: '/usr/bin' })
      });

      expect(cleared).toBe(true);
      expect(calls).toEqual([
        ['claude', 'auth', 'logout'],
        ['codex', 'logout'],
        ['agy', 'logout']
      ]);
      expect(owner.read()).toBeNull();

      const second = await clearPlansIfOff({
        isCloud: true,
        enabled: false,
        owner,
        run: async (command, args) => {
          calls.push([command, ...args]);

          return 0;
        },
        env: () => ({ PATH: '/usr/bin' })
      });

      expect(second).toBe(false);
      expect(calls).toHaveLength(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps the plan signed in for the same userId across phone and computer', async () => {
    const owner = memoryPlanOwnerStore('user-alice');
    const harness = makePersonHarness({ owner });

    const computer = await harness.logins.ensureForWriter('user-alice');
    const phone = await harness.logins.ensureForWriter('user-alice');

    expect(computer).toEqual({ ok: true });
    expect(phone).toEqual({ ok: true });
    expect(harness.runCalls).toEqual([]);
    expect(owner.read()).toBe('user-alice');
  });

  it('installs missing Claude and Codex only on Cloud, hides missing Antigravity, and serializes installs', async () => {
    expect(PLAN_SPECS[AcpId.Claude]?.install).toEqual({ command: 'npm', args: ['i', '-g', '@anthropic-ai/claude-code'] });
    expect(PLAN_SPECS[AcpId.Codex]?.install).toEqual({ command: 'npm', args: ['i', '-g', '@openai/codex@0.177.4'] });
    expect(PLAN_SPECS[AcpId.Antigravity]?.install).toBeUndefined();

    const order: string[] = [];
    const resolvers: (() => void)[] = [];
    const harness = makePersonHarness({
      isCloud: true,
      hasCommand: () => false,
      run: (command, args) => {
        order.push(`start:${args[2]}`);

        return new Promise<number>((resolve) => {
          resolvers.push(() => {
            order.push(`end:${args[2]}`);
            resolve(command === 'npm' ? 0 : 1);
          });
        });
      }
    });

    const rows = await harness.logins.list();
    expect(rows.find((row) => row.agent === AcpId.Antigravity)).toBeUndefined();
    expect(rows.find((row) => row.agent === AcpId.Claude)?.state).toBe(PlanState.Out);

    const claudeStart = harness.logins.start(AcpId.Claude, 'user-alice');
    const codexStart = harness.logins.start(AcpId.Codex, 'user-alice');
    await flush();

    expect(order).toEqual(['start:@anthropic-ai/claude-code']);
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Opening);
    expect(harness.timers[0].ms).toBe(INSTALL_TIMEOUT_MS);

    resolvers[0]();
    await flush();
    expect(order).toEqual([
      'start:@anthropic-ai/claude-code',
      'end:@anthropic-ai/claude-code',
      'start:@openai/codex@0.177.4'
    ]);

    resolvers[1]();
    await Promise.all([claudeStart, codexStart]);
    expect(harness.spawns()).toBe(2);
  });

  it('gives a plain problem when install fails or times out and does not install off Cloud', async () => {
    const offCloud = makePersonHarness({
      isCloud: false,
      hasCommand: () => false
    });

    await offCloud.logins.start(AcpId.Claude, 'user-alice');
    expect(offCloud.runCalls).toEqual([]);
    expect(offCloud.lastRow(AcpId.Claude)?.state).toBe(PlanState.Failed);

    const failing = makePersonHarness({
      isCloud: true,
      hasCommand: () => false,
      run: async () => 1
    });

    await failing.logins.start(AcpId.Codex, 'user-alice');
    expect(failing.spawns()).toBe(0);
    expect(failing.lastRow(AcpId.Codex)?.state).toBe(PlanState.Failed);
    expect(failing.lastRow(AcpId.Codex)?.problem).toBeTruthy();

    let installSignal: AbortSignal | undefined;
    let installTimeoutMs: number | undefined;
    const timingOut = makePersonHarness({
      isCloud: true,
      hasCommand: () => false,
      run: (_command, _args, _env, options) => {
        installSignal = options?.signal;
        installTimeoutMs = options?.timeoutMs;
        return new Promise<number>(() => undefined);
      }
    });

    const pending = timingOut.logins.start(AcpId.Claude, 'user-alice');
    await flush();
    expect(timingOut.timers[0].ms).toBe(INSTALL_TIMEOUT_MS);
    expect(installTimeoutMs).toBe(INSTALL_TIMEOUT_MS);
    expect(installSignal?.aborted).toBe(false);
    timingOut.timers[0].fire();
    await pending;

    expect(installSignal?.aborted).toBe(true);
    expect(timingOut.spawns()).toBe(0);
    expect(timingOut.lastRow(AcpId.Claude)?.state).toBe(PlanState.Failed);
    expect(timingOut.lastRow(AcpId.Claude)?.problem).toContain('5 minutes');
  });

  it('aborts an in-flight install when another writer connects and does not spawn login', async () => {
    let finishInstall: (code: number) => void = () => undefined;
    let installSignal: AbortSignal | undefined;
    let others = false;
    const owner = memoryPlanOwnerStore();
    const harness = makePersonHarness({
      isCloud: true,
      owner,
      othersWriting: () => others,
      hasCommand: () => false,
      run: (_command, _args, _env, options) => {
        installSignal = options?.signal;
        return new Promise<number>((resolve) => {
          finishInstall = resolve;
        });
      }
    });

    const starting = harness.logins.start(AcpId.Claude, 'user-alice');
    await flush();
    expect(owner.read()).toBe('user-alice');

    others = true;
    const leaveResult = await harness.logins.leaveAll();
    expect(leaveResult).toEqual({ ok: true });
    expect(owner.read()).toBeNull();
    expect(installSignal?.aborted).toBe(true);

    finishInstall(0);
    await starting;
    expect(harness.spawns()).toBe(0);
  });

  it('fails with not-alone problem if another writer or owner mismatch appears during install', async () => {
    let finishInstall: (code: number) => void = () => undefined;
    let others = false;
    const owner = memoryPlanOwnerStore();
    const harness = makePersonHarness({
      isCloud: true,
      owner,
      othersWriting: () => others,
      hasCommand: () => false,
      run: () => new Promise<number>((resolve) => {
        finishInstall = resolve;
      })
    });

    const starting = harness.logins.start(AcpId.Claude, 'user-alice');
    await flush();
    others = true;
    finishInstall(0);
    await starting;

    expect(harness.spawns()).toBe(0);
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Failed);
    expect(harness.lastRow(AcpId.Claude)?.problem).toBe(NOT_ALONE_PROBLEM);
  });

  it('aborts an in-flight install when cancelled', async () => {
    let finishInstall: (code: number) => void = () => undefined;
    let installSignal: AbortSignal | undefined;
    const harness = makePersonHarness({
      isCloud: true,
      hasCommand: () => false,
      run: (_command, _args, _env, options) => {
        installSignal = options?.signal;
        return new Promise<number>((resolve) => {
          finishInstall = resolve;
        });
      }
    });

    const starting = harness.logins.start(AcpId.Claude, 'user-alice');
    await flush();
    harness.logins.cancel(AcpId.Claude);
    expect(installSignal?.aborted).toBe(true);
    expect(harness.lastRow(AcpId.Claude)?.state).toBe(PlanState.Out);

    finishInstall(0);
    await starting;
    expect(harness.spawns()).toBe(0);
  });

  it('keeps the owner file in clearPlansIfOff until every logout is confirmed', async () => {
    const owner = memoryPlanOwnerStore('user-alice');
    const kept = await clearPlansIfOff({
      isCloud: true,
      enabled: false,
      owner,
      run: async (_command, args) => (args.includes('status') ? 0 : 1)
    });

    expect(kept).toBe(false);
    expect(owner.read()).toBe('user-alice');

    const cleared = await clearPlansIfOff({
      isCloud: true,
      enabled: false,
      owner,
      run: async (_command, args) => (args.includes('status') ? 1 : 1)
    });

    expect(cleared).toBe(true);
    expect(owner.read()).toBeNull();
  });

  it('times out systemRun returning -1 and kills on abort signal', async () => {
    const timedOut = await systemRun(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], process.env, { timeoutMs: 50 });
    expect(timedOut).toBe(-1);

    const controller = new AbortController();
    const runPromise = systemRun(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], process.env, {
      signal: controller.signal,
      timeoutMs: 10000
    });
    controller.abort();
    const aborted = await runPromise;
    expect(aborted).toBe(-2);
  });
});
