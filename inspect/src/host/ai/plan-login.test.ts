import { describe, expect, it, vi } from 'vitest';
import { PlanState, PlanWay, type PlanRow } from '../../plan-login';
import type { AgentEnv } from '../agents';
import { AcpId, acpAgents, offered } from './acp-agents';
import {
  cleanEnv,
  PLAN_SPECS,
  planLogins,
  readSignIn,
  SIGN_IN_TIMEOUT_MS,
  type PlanProc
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
