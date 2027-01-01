import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { DEFAULT_OPENCODE_PROVIDER, isOpenCodeProvider, OPENCODE_PROVIDERS } from '../../opencode-providers';
import { PlanState, PlanWay, type PlanProvider, type PlanRow } from '../../plan-login';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { feegaHome } from '../feega-home';
import { endWithEngine, killTree } from '../process-tree';
import { NAMES_ENV } from '../redact';
import { envOpenCodeKeyStore } from './opencode-key';
import { AcpId } from './acp-agents';

export type PlanCommand = { command: string; args: string[] };

export type PlanPortContext = {
  env: NodeJS.ProcessEnv;
  active: boolean;
  run: PlanRun;
  spawn?: PlanSpawn;
};

export type PlanPortOps = {
  opening: () => void;
  waiting: (url: string, code: string | null, problem: string | null) => void;
  attach: (proc: PlanProc) => void;
  output: (chunk: string) => void;
  exited: () => Promise<void>;
  fail: (problem: string) => void;
  checking: () => void;
  problem: (problem: string) => void;
  in: () => void;
  finish: () => void;
  write: (text: string) => void;
};

export type PlanPort = {
  cloudOnly?: true;
  status: (ctx: PlanPortContext) => Promise<boolean>;
  leave: (ctx: PlanPortContext, provider?: string) => Promise<boolean>;
  begin: (ctx: PlanPortContext, ops: PlanPortOps) => void;
  submit: (ctx: PlanPortContext, ops: PlanPortOps, text: string, provider?: string) => void;
  providers?: (ctx: PlanPortContext) => PlanProvider[];
};

export type PlanSpec = {
  label: string;
  command: string;
  args: string[];
  way: PlanWay;
  status?: PlanCommand;
  leave?: PlanCommand;
  hosts: string[];
  install?: PlanCommand;
  port: PlanPort;
};

type ProgramSpecInput = Omit<PlanSpec, 'port'> & { status: PlanCommand; leave: PlanCommand };

enum LeaveResult {
  Ok = 'ok',
  Failed = 'failed'
}

const runStatus = async (run: PlanRun, status: PlanCommand, env: NodeJS.ProcessEnv): Promise<number> => {
  try {
    return await run(status.command, [...status.args], env);
  } catch {
    return -1;
  }
};

const confirmLeave = async (run: PlanRun, leave: PlanCommand, status: PlanCommand, env: NodeJS.ProcessEnv): Promise<number> => {
  let exitCode = -1;

  try {
    exitCode = await run(leave.command, [...leave.args], env);
  } catch {
    exitCode = -1;
  }

  if (exitCode === EXIT_OK) {
    return EXIT_OK;
  }

  return (await runStatus(run, status, env)) > EXIT_OK ? EXIT_OK : exitCode;
};

const programPort = (input: ProgramSpecInput): PlanPort => ({
  status: async (ctx) => (await runStatus(ctx.run, input.status, ctx.env)) === EXIT_OK,
  leave: async (ctx) => (await confirmLeave(ctx.run, input.leave, input.status, ctx.env)) === EXIT_OK,
  begin: (ctx, ops) => {
    if (!ctx.spawn) {
      ops.fail(START_FAILED_PROBLEM);
      return;
    }
    let proc: PlanProc;
    try {
      proc = ctx.spawn(input.command, [...input.args], ctx.env);
    } catch {
      ops.fail(START_FAILED_PROBLEM);
      return;
    }
    ops.attach(proc);
    ops.opening();
    proc.onData(ops.output);
    proc.onError(() => ops.fail(START_FAILED_PROBLEM));
    proc.onExit(() => void ops.exited());
  },
  submit: (_ctx, ops, text) => {
    if (input.way !== PlanWay.PasteCode) {
      return;
    }
    const trimmed = text.trim();
    if (!PASTE_CODE_PATTERN.test(trimmed)) {
      ops.problem(INVALID_CODE_PROBLEM);
      return;
    }
    ops.checking();
    ops.write(`${trimmed}\n`);
  }
});

const clearKey = (env: NodeJS.ProcessEnv, provider?: string): boolean => {
  const store = envOpenCodeKeyStore(env);

  return !store || store.clear(provider);
};

const providersOf = (ctx: PlanPortContext): PlanProvider[] => {
  const connected = new Set(ctx.active ? (envOpenCodeKeyStore(ctx.env)?.connected() ?? []) : []);

  return OPENCODE_PROVIDERS.map(({ id, label, url }) => ({ id, label, url, connected: connected.has(id) }));
};

const keyPort = (signInUrl: string): PlanPort => ({
  cloudOnly: true,
  status: (ctx) => Promise.resolve(ctx.active && (envOpenCodeKeyStore(ctx.env)?.connected().length ?? 0) > 0),
  leave: (ctx, provider) => Promise.resolve(!ctx.active || clearKey(ctx.env, provider)),
  providers: providersOf,
  begin: (_ctx, ops) => {
    ops.waiting(signInUrl, null, null);
  },
  submit: (ctx, ops, text, provider) => {
    if (!ctx.active) {
      return;
    }
    const target = provider ?? DEFAULT_OPENCODE_PROVIDER;
    if (!isOpenCodeProvider(target)) {
      ops.problem(UNKNOWN_PROVIDER_PROBLEM);
      return;
    }
    const trimmed = text.trim();
    if (!PASTE_CODE_PATTERN.test(trimmed)) {
      ops.problem(INVALID_KEY_PROBLEM);
      return;
    }
    const store = envOpenCodeKeyStore(ctx.env);
    if (!store || !store.write(target, trimmed)) {
      ops.problem(KEY_SAVE_PROBLEM);
      return;
    }
    ops.finish();
    ops.in();
  }
});

const onCloudHost = (): boolean => process.env[HOST_ENV] === CLOUD_SANDBOX_HOST;

const programSpec = (input: ProgramSpecInput): PlanSpec => ({ ...input, port: programPort(input) });

export const PLAN_SPECS: Partial<Record<AcpId, PlanSpec>> = {
  [AcpId.Claude]: programSpec({
    label: 'Claude',
    command: 'claude',
    args: ['auth', 'login', '--claudeai'],
    way: PlanWay.PasteCode,
    status: { command: 'claude', args: ['auth', 'status'] },
    leave: { command: 'claude', args: ['auth', 'logout'] },
    hosts: ['claude.ai', 'claude.com', 'platform.claude.com'],
    install: { command: 'npm', args: ['i', '-g', '@anthropic-ai/claude-code'] }
  }),
  [AcpId.Codex]: programSpec({
    label: 'Codex',
    command: 'codex',
    args: ['login', '--device-auth'],
    way: PlanWay.ShowCode,
    status: { command: 'codex', args: ['login', 'status'] },
    leave: { command: 'codex', args: ['logout'] },
    hosts: ['auth.openai.com'],
    install: { command: 'npm', args: ['i', '-g', '@openai/codex@0.177.4'] }
  }),
  [AcpId.Antigravity]: programSpec({
    label: 'Antigravity',
    command: 'agy',
    args: ['login', '--no-browser'],
    way: PlanWay.PasteCode,
    status: { command: 'agy', args: ['login', '--status'] },
    leave: { command: 'agy', args: ['logout'] },
    hosts: ['accounts.google.com', 'antigravity.google']
  }),
  [AcpId.OpenCode]: {
    label: 'OpenCode',
    command: 'opencode',
    args: [],
    way: PlanWay.Key,
    hosts: ['opencode.ai'],
    install: { command: 'npm', args: ['i', '-g', 'opencode-ai@1.19.6'] },
    port: keyPort('https://opencode.ai/auth')
  }
};

export const SIGN_IN_TIMEOUT_MS = 15 * 60 * 1000;
export const INSTALL_TIMEOUT_MS = 5 * 60 * 1000;
export const RUN_TIMEOUT_MS = 20 * 1000;
export const NOT_ALONE_PROBLEM = 'Your own plan works only when you are alone in the project.';
export const SIGN_OUT_REFUSED_REASON = 'Could not sign out the previous plan yet. Try again.';

const PLAN_OWNER_FILE = join('.config', 'feega', 'plan-owner.json');
const INSTALL_FAILED_PROBLEM = 'Could not install this agent. Try again.';
const INSTALL_TIMED_OUT_PROBLEM = 'Installing this agent timed out after 5 minutes.';
const PROGRAM_MISSING_PROBLEM = 'This agent is not installed here.';
const WINDOWS_EXTS = ['', '.cmd', '.exe', '.bat'];
const EXIT_TIMEOUT = -2;

const BUFFER_LIMIT = 16 * 1024;
const ANSI_PATTERN = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b\[[0-?]*[ -/]*[@-~]/g;
const CHUNK_URL_PATTERN = /https:\/\/[^\s<>"')\]]+(?=\s)/gi;
const END_URL_PATTERN = /https:\/\/[^\s<>"')\]]+/gi;
const DEVICE_CODE_PATTERN = /(?<![A-Z0-9-])[A-Z0-9]{4}-[A-Z0-9]{4,5}(?![A-Z0-9-])/;
const PASTE_CODE_PATTERN = /^[A-Za-z0-9_#.~/+=-]{6,2000}$/;
const TRAILING_PUNCT = /[.,;:!?]+$/;
const STRIPPED_PREFIXES = ['ANTHROPIC_', 'OPENAI_', 'CLAUDE_CODE_', 'FEEGA_', 'OPENCODE_'];
const STRIPPED_KEYS = new Set(['GEMINI_API_KEY', 'GOOGLE_API_KEY']);
const KEPT_KEYS = new Set(['PATH', 'HOME', 'USER', 'SHELL', 'LANG', 'TMPDIR']);
const BROWSER_NOOP = '/bin/true';
const TIMED_OUT_PROBLEM = 'Sign-in timed out after 15 minutes.';
const START_FAILED_PROBLEM = 'Could not start sign-in.';
const SIGN_IN_FAILED_PROBLEM = 'Sign-in did not complete.';
const SIGN_OUT_FAILED_PROBLEM = 'Could not sign out.';
const INVALID_CODE_PROBLEM = 'That code does not look valid. Paste the full code from your browser.';
const INVALID_KEY_PROBLEM = 'That key does not look valid. Paste the full key from opencode.ai.';
const UNKNOWN_PROVIDER_PROBLEM = 'That provider is not supported.';
const KEY_SAVE_PROBLEM = 'Could not save the key. Try again.';
const EXIT_OK = 0;

export enum ReadMode {
  Chunk = 'chunk',
  End = 'end'
}

export type PlanProc = {
  onData: (listener: (chunk: string) => void) => void;
  onExit: (listener: (code: number | null) => void) => void;
  onError: (listener: () => void) => void;
  write: (text: string) => void;
  kill: () => void;
};

export type PlanRunOptions = { signal?: AbortSignal; timeoutMs?: number };

export type PlanRun = (
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  options?: PlanRunOptions
) => Promise<number>;

export type PlanSpawn = (command: string, args: string[], env: NodeJS.ProcessEnv) => PlanProc;

export type PlanTimer = { cancel: () => void };

export type PlanOwnerStore = {
  read: () => string | null;
  write: (userId: string) => void;
  clear: () => void;
};

export type WriterCheckResult = { ok: true } | { ok: false; reason: string };

export const planOwnerPath = (home: string = feegaHome()): string => join(home, PLAN_OWNER_FILE);

export function filePlanOwnerStore(path: string = planOwnerPath()): PlanOwnerStore {
  return {
    read: () => {
      try {
        const parsed = JSON.parse(readFileSync(path, 'utf8')) as { userId?: unknown };

        return typeof parsed.userId === 'string' && parsed.userId !== '' ? parsed.userId : null;
      } catch {
        return null;
      }
    },
    write: (userId: string) => {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify({ userId }), 'utf8');
    },
    clear: () => {
      rmSync(path, { force: true });
    }
  };
}

export function memoryPlanOwnerStore(initial: string | null = null): PlanOwnerStore {
  let current: string | null = initial;

  return {
    read: () => current,
    write: (userId: string) => {
      current = userId;
    },
    clear: () => {
      current = null;
    }
  };
}

export function hasProgram(command: string, env: NodeJS.ProcessEnv): boolean {
  const dirs = (env.PATH ?? '').split(delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? WINDOWS_EXTS : [''];

  return dirs.some((dir) => exts.some((ext) => existsSync(join(dir, `${command}${ext}`))));
}

export type ClearOffDeps = {
  isCloud: boolean;
  enabled: boolean;
  owner: PlanOwnerStore;
  run: PlanRun;
  env?: () => NodeJS.ProcessEnv;
  hasCommand?: (command: string, env: NodeJS.ProcessEnv) => boolean;
};

const leavesWithoutProgram = (spec: PlanSpec): boolean => spec.way === PlanWay.Key;

export async function clearPlansIfOff(deps: ClearOffDeps): Promise<boolean> {
  if (!deps.isCloud || deps.enabled) {
    return false;
  }

  if (deps.owner.read() === null) {
    return false;
  }

  const env = cleanEnv(deps.env ? deps.env() : process.env);
  const active = deps.env !== undefined || onCloudHost();
  let allConfirmed = true;

  for (const [, spec] of specEntries()) {
    if (!leavesWithoutProgram(spec) && deps.hasCommand && !deps.hasCommand(spec.command, env)) {
      continue;
    }

    const left = await spec.port.leave({ env, active, run: deps.run });

    if (!left) {
      allConfirmed = false;
    }
  }

  if (!allConfirmed) {
    return false;
  }

  deps.owner.clear();

  return true;
}

export type PlanLoginDeps = {
  spawn: PlanSpawn;
  run: PlanRun;
  post: (rows: PlanRow[]) => void;
  now: () => number;
  setTimer: (fn: () => void, ms: number) => PlanTimer;
  env?: () => NodeJS.ProcessEnv;
  owner?: PlanOwnerStore;
  othersWriting?: (userId: string) => boolean;
  endAgents?: (agents: string[]) => Promise<void>;
  isCloud?: boolean;
  offers?: string[];
  hasCommand?: (command: string, env: NodeJS.ProcessEnv) => boolean;
};

export type PlanLogins = {
  list: () => Promise<PlanRow[]>;
  start: (agent: string, actorId?: string) => Promise<void>;
  code: (agent: string, text: string, provider?: string) => void;
  cancel: (agent: string) => void;
  leave: (agent: string, provider?: string) => Promise<void>;
  leaveAll: () => Promise<WriterCheckResult>;
  owner: () => string | null;
  needsWriterCheck: (userId: string) => boolean;
  signOutStuck: () => boolean;
  ensureForWriter: (userId: string) => Promise<WriterCheckResult>;
  stop: () => void;
};

type ParsedSignIn = { url: string | null; code: string | null };

type Attempt = {
  id: number;
  proc: PlanProc | null;
  timer: PlanTimer;
  buffer: string;
  active: boolean;
  deadline: number;
};

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, '');
}

function listedKeysOf(env: NodeJS.ProcessEnv): Set<string> {
  const raw = env[NAMES_ENV] ?? '';

  return new Set(raw.split(',').map((name) => name.trim()).filter(Boolean));
}

function isStrippedKey(key: string, listed: Set<string>): boolean {
  if (KEPT_KEYS.has(key)) {
    return false;
  }

  if (STRIPPED_KEYS.has(key) || listed.has(key)) {
    return true;
  }

  return STRIPPED_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function cleanEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const cleaned: NodeJS.ProcessEnv = {};
  const listed = listedKeysOf(env);

  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || isStrippedKey(key, listed)) {
      continue;
    }

    cleaned[key] = value;
  }

  cleaned.BROWSER = BROWSER_NOOP;

  return cleaned;
}

function allowedUrl(raw: string, hosts: string[]): string | null {
  const trimmed = raw.replace(TRAILING_PUNCT, '');

  try {
    const parsed = new URL(trimmed);

    if (parsed.protocol !== 'https:') {
      return null;
    }

    if (!hosts.includes(parsed.hostname.toLowerCase())) {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function readSignIn(text: string, spec: PlanSpec, mode: ReadMode = ReadMode.Chunk): ParsedSignIn {
  const plain = stripAnsi(text);
  const pattern = mode === ReadMode.Chunk ? CHUNK_URL_PATTERN : END_URL_PATTERN;
  pattern.lastIndex = 0;

  let url: string | null = null;
  let match = pattern.exec(plain);

  while (match !== null) {
    const found = allowedUrl(match[0], spec.hosts);

    if (found !== null) {
      url = found;
      break;
    }

    match = pattern.exec(plain);
  }

  if (spec.way !== PlanWay.ShowCode) {
    return { url, code: null };
  }

  const codeMatch = DEVICE_CODE_PATTERN.exec(plain);

  return { url, code: codeMatch ? codeMatch[0] : null };
}

function baseRow(agent: string, spec: PlanSpec): PlanRow {
  return {
    agent,
    label: spec.label,
    way: spec.way,
    state: PlanState.Out,
    url: null,
    code: null,
    problem: null
  };
}

export const offersOf = (setting: string | undefined): string[] => (setting ?? '').split(',').filter((agent) => PLAN_SPECS[agent as AcpId] !== undefined);

function specEntries(): [string, PlanSpec][] {
  return Object.entries(PLAN_SPECS).filter((entry): entry is [string, PlanSpec] => entry[1] !== undefined);
}

export function planLogins(deps: PlanLoginDeps): PlanLogins {
  const rows = new Map<string, PlanRow>();
  const attempts = new Map<string, Attempt>();
  const installAborts = new Map<string, AbortController>();
  const generations = new Map<string, number>();
  const ownerStore = deps.owner ?? memoryPlanOwnerStore();
  let nextAttemptId = 0;
  let installChain: Promise<void> = Promise.resolve();
  let leaving: Promise<WriterCheckResult> | null = null;
  let signOutFailed = false;
  let stopped = false;

  for (const [agent, spec] of specEntries()) {
    rows.set(agent, baseRow(agent, spec));
  }

  const isOffered = (agent: string): boolean => deps.offers === undefined || deps.offers.includes(agent);
  const isActive = (spec: PlanSpec): boolean => !spec.port.cloudOnly || deps.isCloud === true;
  const portContext = (spec: PlanSpec, env: NodeJS.ProcessEnv): PlanPortContext => ({ env, active: isActive(spec), run: deps.run, spawn: deps.spawn });
  const copyRow = (row: PlanRow): PlanRow => ({
    ...row,
    ...(row.providers ? { providers: row.providers.map((item) => ({ ...item })) } : {})
  });
  const rowFor = (agent: string, spec: PlanSpec, env: NodeJS.ProcessEnv = getEnv()): PlanRow => ({
    ...baseRow(agent, spec),
    ...(spec.port.providers ? { providers: spec.port.providers(portContext(spec, env)) } : {})
  });
  const anyProviderIn = (row: PlanRow): boolean => row.providers?.some((item) => item.connected) === true;
  const snapshot = (): PlanRow[] => [...rows.values()].filter((row) => isOffered(row.agent)).map(copyRow);

  const publish = (): PlanRow[] => {
    const current = snapshot();
    deps.post(current);

    return current;
  };

  const getEnv = (): NodeJS.ProcessEnv => cleanEnv(deps.env ? deps.env() : process.env);

  const isAvailable = (spec: PlanSpec, env: NodeJS.ProcessEnv): boolean => (deps.hasCommand ? deps.hasCommand(spec.command, env) : true);

  const bumpGen = (agent: string): number => {
    const next = (generations.get(agent) ?? 0) + 1;
    generations.set(agent, next);

    return next;
  };

  const closeAttempt = (agent: string, attempt: Attempt): void => {
    if (!attempt.active) {
      return;
    }

    attempt.active = false;
    attempt.buffer = '';
    attempt.timer.cancel();

    if (attempts.get(agent)?.id === attempt.id) {
      attempts.delete(agent);
    }
  };

  const stopActive = (agent: string): void => {
    const attempt = attempts.get(agent);

    if (!attempt) {
      return;
    }

    closeAttempt(agent, attempt);
    attempt.proc?.kill();
  };

  const setRow = (agent: string, next: PlanRow): void => {
    rows.set(agent, next);
    publish();
  };

  const failAttempt = (agent: string, spec: PlanSpec, attempt: Attempt, problem: string): void => {
    if (!attempt.active) {
      return;
    }

    closeAttempt(agent, attempt);
    attempt.proc?.kill();
    const base = rowFor(agent, spec);
    const state = anyProviderIn(base) ? PlanState.In : PlanState.Failed;
    setRow(agent, { ...base, state, problem });
  };

  const isBusy = (agent: string): boolean => {
    const state = rows.get(agent)?.state;

    return state === PlanState.Opening || state === PlanState.Waiting || state === PlanState.Checking;
  };

  const rowAfterLeave = (agent: string, spec: PlanSpec, result: LeaveResult, env: NodeJS.ProcessEnv): PlanRow => {
    const base = rowFor(agent, spec, env);
    if (result === LeaveResult.Ok) {
      return { ...base, state: anyProviderIn(base) ? PlanState.In : PlanState.Out };
    }

    return { ...base, state: anyProviderIn(base) ? PlanState.In : PlanState.Failed, problem: SIGN_OUT_FAILED_PROBLEM };
  };

  const list = async (): Promise<PlanRow[]> => {
    const env = getEnv();

    for (const [agent, spec] of specEntries()) {
      if (isBusy(agent)) {
        continue;
      }

      if (!isAvailable(spec, env)) {
        if (!spec.install) {
          rows.delete(agent);
          continue;
        }

        rows.set(agent, rowFor(agent, spec, env));
        continue;
      }

      const gen = bumpGen(agent);
      const ctx = portContext(spec, env);
      const signedIn = await spec.port.status(ctx);

      if (generations.get(agent) !== gen || isBusy(agent)) {
        continue;
      }

      if (signedIn && ownerStore.read() === null) {
        await deps.endAgents?.([agent]);
        const left = await spec.port.leave(ctx);

        if (generations.get(agent) !== gen || isBusy(agent)) {
          continue;
        }

        if (!left) {
          signOutFailed = true;
        }

        rows.set(agent, rowAfterLeave(agent, spec, left ? LeaveResult.Ok : LeaveResult.Failed, env));
        continue;
      }

      rows.set(agent, {
        ...rowFor(agent, spec, env),
        state: signedIn ? PlanState.In : PlanState.Out
      });
    }

    return publish();
  };

  const handleData = (agent: string, spec: PlanSpec, attempt: Attempt, chunk: string): void => {
    if (!attempt.active) {
      return;
    }

    const row = rows.get(agent);

    if (!row || row.state !== PlanState.Opening) {
      return;
    }

    if (attempt.buffer.length < BUFFER_LIMIT) {
      const remaining = BUFFER_LIMIT - attempt.buffer.length;
      attempt.buffer += stripAnsi(chunk).slice(0, remaining);
    }

    const found = readSignIn(attempt.buffer, spec, ReadMode.Chunk);

    if (spec.way === PlanWay.PasteCode && found.url !== null) {
      attempt.buffer = '';
      setRow(agent, { ...row, state: PlanState.Waiting, url: found.url, code: null, problem: null });
      return;
    }

    if (spec.way === PlanWay.ShowCode && found.url !== null && found.code !== null) {
      attempt.buffer = '';
      setRow(agent, { ...row, state: PlanState.Waiting, url: found.url, code: found.code, problem: null });
    }
  };

  const handleExit = async (agent: string, spec: PlanSpec, attempt: Attempt): Promise<void> => {
    if (!attempt.active) {
      return;
    }

    const gen = bumpGen(agent);
    closeAttempt(agent, attempt);

    const signedIn = await spec.port.status(portContext(spec, getEnv()));

    if (generations.get(agent) !== gen || attempts.has(agent)) {
      return;
    }

    if (signedIn) {
      setRow(agent, { ...baseRow(agent, spec), state: PlanState.In });
      return;
    }

    setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem: SIGN_IN_FAILED_PROBLEM });
  };

  const portOps = (agent: string, spec: PlanSpec, attempt: Attempt): PlanPortOps => ({
    opening: () => setRow(agent, { ...rowFor(agent, spec), state: PlanState.Opening }),
    waiting: (url, code, problem) => setRow(agent, { ...rowFor(agent, spec), state: PlanState.Waiting, url, code, problem }),
    attach: (proc) => {
      attempt.proc = proc;
    },
    output: (chunk) => handleData(agent, spec, attempt, chunk),
    exited: () => handleExit(agent, spec, attempt),
    fail: (problem) => failAttempt(agent, spec, attempt, problem),
    checking: () => {
      const row = rows.get(agent);
      if (row) {
        setRow(agent, { ...row, state: PlanState.Checking, problem: null });
      }
    },
    problem: (problem) => {
      const row = rows.get(agent);
      if (row) {
        setRow(agent, { ...row, problem });
      }
    },
    in: () => setRow(agent, { ...rowFor(agent, spec), state: PlanState.In }),
    finish: () => closeAttempt(agent, attempt),
    write: (text) => {
      attempt.proc?.write(text);
    }
  });

  const abortInstall = (agent: string): boolean => {
    const controller = installAborts.get(agent);

    if (!controller) {
      return false;
    }

    installAborts.delete(agent);
    controller.abort();

    return true;
  };

  const runWithTimeout = async (agent: string, install: PlanCommand, env: NodeJS.ProcessEnv): Promise<number> => {
    const controller = new AbortController();
    installAborts.set(agent, controller);
    let expire: (code: number) => void = () => undefined;
    const timeout = new Promise<number>((resolve) => (expire = resolve));
    const timer = deps.setTimer(() => {
      controller.abort();
      expire(EXIT_TIMEOUT);
    }, INSTALL_TIMEOUT_MS);

    const job = (async () => {
      try {
        return await deps.run(install.command, [...install.args], env, {
          signal: controller.signal,
          timeoutMs: INSTALL_TIMEOUT_MS
        });
      } catch {
        return -1;
      }
    })();

    const code = await Promise.race([job, timeout]);
    timer.cancel();

    if (installAborts.get(agent) === controller) {
      installAborts.delete(agent);
    }

    return code;
  };

  const installProgram = (agent: string, spec: PlanSpec, gen: number, env: NodeJS.ProcessEnv): Promise<number> => {
    const task = installChain.then(async () => {
      if (stopped || generations.get(agent) !== gen) {
        return -1;
      }

      return runWithTimeout(agent, spec.install!, env);
    });

    installChain = task.then(
      () => undefined,
      () => undefined
    );

    return task;
  };

  const start = async (agent: string, actorId?: string): Promise<void> => {
    const spec = PLAN_SPECS[agent as AcpId];

    if (!spec || !isOffered(agent) || !isActive(spec)) {
      return;
    }

    if (deps.othersWriting?.(actorId ?? '')) {
      setRow(agent, { ...rowFor(agent, spec), state: PlanState.Failed, problem: NOT_ALONE_PROBLEM });
      return;
    }

    if (actorId) {
      ownerStore.write(actorId);
    }

    stopActive(agent);
    const gen = bumpGen(agent);
    const env = getEnv();

    if (!isAvailable(spec, env)) {
      if (!deps.isCloud || !spec.install) {
        setRow(agent, { ...rowFor(agent, spec), state: PlanState.Failed, problem: PROGRAM_MISSING_PROBLEM });
        return;
      }

      setRow(agent, { ...rowFor(agent, spec), state: PlanState.Opening });
      const installCode = await installProgram(agent, spec, gen, env);

      if (stopped || generations.get(agent) !== gen) {
        return;
      }

      if (installCode !== EXIT_OK) {
        const problem = installCode === EXIT_TIMEOUT ? INSTALL_TIMED_OUT_PROBLEM : INSTALL_FAILED_PROBLEM;
        setRow(agent, { ...rowFor(agent, spec), state: PlanState.Failed, problem });
        return;
      }

      if (deps.othersWriting?.(actorId ?? '') || (actorId && ownerStore.read() !== actorId)) {
        setRow(agent, { ...rowFor(agent, spec), state: PlanState.Failed, problem: NOT_ALONE_PROBLEM });
        return;
      }
    }

    nextAttemptId += 1;

    const attempt: Attempt = {
      id: nextAttemptId,
      proc: null,
      timer: { cancel: () => undefined },
      buffer: '',
      active: true,
      deadline: deps.now() + SIGN_IN_TIMEOUT_MS
    };

    attempts.set(agent, attempt);
    attempt.timer = deps.setTimer(() => failAttempt(agent, spec, attempt, TIMED_OUT_PROBLEM), SIGN_IN_TIMEOUT_MS);
    spec.port.begin(portContext(spec, getEnv()), portOps(agent, spec, attempt));
  };

  const code = (agent: string, text: string, provider?: string): void => {
    const spec = PLAN_SPECS[agent as AcpId];
    const row = rows.get(agent);
    const attempt = attempts.get(agent);

    if (!spec || !row || !attempt || !attempt.active || row.state !== PlanState.Waiting) {
      return;
    }

    spec.port.submit(portContext(spec, getEnv()), portOps(agent, spec, attempt), text, provider);
  };

  const cancel = (agent: string): void => {
    const spec = PLAN_SPECS[agent as AcpId];

    if (!spec) {
      return;
    }

    const hadAttempt = attempts.has(agent);
    const hadInstall = abortInstall(agent);
    const wasBusy = isBusy(agent);
    const failed = rows.get(agent)?.state === PlanState.Failed;
    stopActive(agent);
    bumpGen(agent);

    if (hadAttempt || hadInstall || wasBusy || failed) {
      const base = rowFor(agent, spec);
      setRow(agent, { ...base, state: anyProviderIn(base) ? PlanState.In : PlanState.Out });
    }
  };

  const leave = async (agent: string, provider?: string): Promise<void> => {
    const spec = PLAN_SPECS[agent as AcpId];

    if (!spec) {
      return;
    }

    if (provider !== undefined && spec.port.providers && !isOpenCodeProvider(provider)) {
      return;
    }

    stopActive(agent);
    const gen = bumpGen(agent);
    const env = getEnv();
    await deps.endAgents?.([agent]);
    const left = await spec.port.leave(portContext(spec, env), provider);

    if (generations.get(agent) !== gen || attempts.has(agent)) {
      return;
    }

    setRow(agent, rowAfterLeave(agent, spec, left ? LeaveResult.Ok : LeaveResult.Failed, env));
  };

  const runLeaveAll = async (): Promise<WriterCheckResult> => {
    const env = getEnv();
    let anyFailed = false;

    for (const [agent] of specEntries()) {
      stopActive(agent);
      abortInstall(agent);
      bumpGen(agent);
    }
    await deps.endAgents?.(specEntries().map(([agent]) => agent));

    for (const [agent, spec] of specEntries()) {
      if (!leavesWithoutProgram(spec) && !isAvailable(spec, env)) {
        continue;
      }

      const gen = bumpGen(agent);
      const left = await spec.port.leave(portContext(spec, env));

      if (generations.get(agent) !== gen || attempts.has(agent)) {
        continue;
      }

      if (!left) {
        anyFailed = true;
      }

      rows.set(agent, rowAfterLeave(agent, spec, left ? LeaveResult.Ok : LeaveResult.Failed, env));
    }

    publish();

    if (anyFailed) {
      signOutFailed = true;
      return { ok: false, reason: SIGN_OUT_REFUSED_REASON };
    }

    signOutFailed = false;
    ownerStore.clear();

    return { ok: true };
  };

  const leaveAll = (): Promise<WriterCheckResult> => {
    if (leaving) {
      return leaving;
    }

    const pending = runLeaveAll().finally(() => {
      leaving = null;
    });
    leaving = pending;

    return pending;
  };

  const anySignedIn = (): boolean => [...rows.values()].some((row) => row.state === PlanState.In);

  const needsWriterCheck = (userId: string): boolean => {
    if (leaving !== null || signOutFailed) {
      return true;
    }

    const currentOwner = ownerStore.read();

    if (currentOwner === null) {
      return anySignedIn();
    }

    return currentOwner !== userId;
  };

  const signOutStuck = (): boolean => signOutFailed && leaving === null;

  const ensureForWriter = async (userId: string): Promise<WriterCheckResult> => {
    if (!needsWriterCheck(userId)) {
      return { ok: true };
    }

    return leaveAll();
  };

  const stop = (): void => {
    stopped = true;

    for (const agent of [...installAborts.keys()]) {
      abortInstall(agent);
    }

    for (const agent of [...attempts.keys()]) {
      stopActive(agent);
      bumpGen(agent);
    }
  };

  return { list, start, code, cancel, leave, leaveAll, owner: () => ownerStore.read(), needsWriterCheck,
    signOutStuck, ensureForWriter, stop };
}

export const systemSpawn: PlanSpawn = (command, args, env) => {
  const child = spawn(command, args, {
    detached: process.platform !== 'win32',
    stdio: ['pipe', 'pipe', 'pipe'],
    env
  });

  endWithEngine(child);

  const onData = (listener: (chunk: string) => void): void => {
    child.stdout?.on('data', (chunk: Buffer | string) => listener(String(chunk)));
    child.stderr?.on('data', (chunk: Buffer | string) => listener(String(chunk)));
  };

  const onExit = (listener: (code: number | null) => void): void => {
    child.once('close', (exitCode) => listener(exitCode));
  };

  const onError = (listener: () => void): void => {
    child.once('error', () => listener());
  };

  const write = (text: string): void => {
    if (!child.stdin || child.stdin.destroyed) {
      return;
    }

    child.stdin.write(text);
  };

  const kill = (): void => {
    if (!child.pid) {
      return;
    }

    killTree(child.pid, 'SIGTERM');
  };

  return { onData, onExit, onError, write, kill };
};

export const systemRun: PlanRun = (command, args, env, options) =>
  new Promise((resolve) => {
    if (options?.signal?.aborted) {
      resolve(EXIT_TIMEOUT);
      return;
    }

    const child = spawn(command, args, {
      detached: process.platform !== 'win32',
      stdio: 'ignore',
      env
    });

    let settled = false;
    const finish = (code: number): void => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onAbort);
      resolve(code);
    };

    const killChild = (): void => {
      if (child.pid) {
        killTree(child.pid, 'SIGTERM');
      }
    };

    const onAbort = (): void => {
      killChild();
      finish(EXIT_TIMEOUT);
    };

    const timer = setTimeout(() => {
      killChild();
      finish(-1);
    }, options?.timeoutMs ?? RUN_TIMEOUT_MS);

    options?.signal?.addEventListener('abort', onAbort, { once: true });
    child.once('error', () => finish(-1));
    child.once('close', (code) => finish(code === EXIT_OK ? EXIT_OK : 1));
  });

export const systemTimer = (fn: () => void, ms: number): PlanTimer => {
  const handle = setTimeout(fn, ms);

  return { cancel: () => clearTimeout(handle) };
};
