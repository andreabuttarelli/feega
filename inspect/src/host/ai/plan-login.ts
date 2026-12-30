import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { PlanState, PlanWay, type PlanRow } from '../../plan-login';
import { feegaHome } from '../feega-home';
import { endWithEngine, killTree } from '../process-tree';
import { NAMES_ENV } from '../redact';
import { AcpId } from './acp-agents';

export type PlanCommand = { command: string; args: string[] };

export type PlanSpec = {
  label: string;
  command: string;
  args: string[];
  way: PlanWay;
  status: PlanCommand;
  leave: PlanCommand;
  hosts: string[];
  install?: PlanCommand;
};

export const PLAN_SPECS: Partial<Record<AcpId, PlanSpec>> = {
  [AcpId.Claude]: {
    label: 'Claude',
    command: 'claude',
    args: ['auth', 'login', '--claudeai'],
    way: PlanWay.PasteCode,
    status: { command: 'claude', args: ['auth', 'status'] },
    leave: { command: 'claude', args: ['auth', 'logout'] },
    hosts: ['claude.ai', 'claude.com', 'platform.claude.com'],
    install: { command: 'npm', args: ['i', '-g', '@anthropic-ai/claude-code'] }
  },
  [AcpId.Codex]: {
    label: 'Codex',
    command: 'codex',
    args: ['login', '--device-auth'],
    way: PlanWay.ShowCode,
    status: { command: 'codex', args: ['login', 'status'] },
    leave: { command: 'codex', args: ['logout'] },
    hosts: ['auth.openai.com'],
    install: { command: 'npm', args: ['i', '-g', '@openai/codex@0.177.4'] }
  },
  [AcpId.Antigravity]: {
    label: 'Antigravity',
    command: 'agy',
    args: ['login', '--no-browser'],
    way: PlanWay.PasteCode,
    status: { command: 'agy', args: ['login', '--status'] },
    leave: { command: 'agy', args: ['logout'] },
    hosts: ['accounts.google.com', 'antigravity.google']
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
const PROGRAM_MISSING_PROBLEM = 'This agent is not installed on this machine.';
const WINDOWS_EXTS = ['', '.cmd', '.exe', '.bat'];
const EXIT_TIMEOUT = -2;

const BUFFER_LIMIT = 16 * 1024;
const ANSI_PATTERN = /\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b\[[0-?]*[ -/]*[@-~]/g;
const CHUNK_URL_PATTERN = /https:\/\/[^\s<>"')\]]+(?=\s)/gi;
const END_URL_PATTERN = /https:\/\/[^\s<>"')\]]+/gi;
const DEVICE_CODE_PATTERN = /(?<![A-Z0-9-])[A-Z0-9]{4}-[A-Z0-9]{4,5}(?![A-Z0-9-])/;
const PASTE_CODE_PATTERN = /^[A-Za-z0-9_#.~/+=-]{6,2000}$/;
const TRAILING_PUNCT = /[.,;:!?]+$/;
const STRIPPED_PREFIXES = ['ANTHROPIC_', 'OPENAI_', 'CLAUDE_CODE_', 'FEEGA_'];
const STRIPPED_KEYS = new Set(['GEMINI_API_KEY', 'GOOGLE_API_KEY']);
const KEPT_KEYS = new Set(['PATH', 'HOME', 'USER', 'SHELL', 'LANG', 'TMPDIR']);
const BROWSER_NOOP = '/bin/true';
const TIMED_OUT_PROBLEM = 'Sign-in timed out after 15 minutes.';
const START_FAILED_PROBLEM = 'Could not start sign-in.';
const SIGN_IN_FAILED_PROBLEM = 'Sign-in did not complete.';
const SIGN_OUT_FAILED_PROBLEM = 'Could not sign out.';
const INVALID_CODE_PROBLEM = 'That code does not look valid. Paste the full code from your browser.';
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

async function runStatus(run: PlanRun, spec: PlanSpec, env: NodeJS.ProcessEnv): Promise<number> {
  try {
    return await run(spec.status.command, [...spec.status.args], env);
  } catch {
    return -1;
  }
}

async function confirmLeave(run: PlanRun, spec: PlanSpec, env: NodeJS.ProcessEnv): Promise<number> {
  let exitCode = -1;

  try {
    exitCode = await run(spec.leave.command, [...spec.leave.args], env);
  } catch {
    exitCode = -1;
  }

  if (exitCode === EXIT_OK) {
    return EXIT_OK;
  }

  return (await runStatus(run, spec, env)) > EXIT_OK ? EXIT_OK : exitCode;
}

export async function clearPlansIfOff(deps: ClearOffDeps): Promise<boolean> {
  if (!deps.isCloud || deps.enabled) {
    return false;
  }

  if (deps.owner.read() === null) {
    return false;
  }

  const env = cleanEnv(deps.env ? deps.env() : process.env);
  let allConfirmed = true;

  for (const [, spec] of specEntries()) {
    if (deps.hasCommand && !deps.hasCommand(spec.command, env)) {
      continue;
    }

    const exitCode = await confirmLeave(deps.run, spec, env);

    if (exitCode !== EXIT_OK) {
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
  code: (agent: string, text: string) => void;
  cancel: (agent: string) => void;
  leave: (agent: string) => Promise<void>;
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
  proc: PlanProc;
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
  const snapshot = (): PlanRow[] => [...rows.values()].filter((row) => isOffered(row.agent)).map((row) => ({ ...row }));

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
    attempt.proc.kill();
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
    attempt.proc.kill();
    setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem });
  };

  const isBusy = (agent: string): boolean => {
    const state = rows.get(agent)?.state;

    return state === PlanState.Opening || state === PlanState.Waiting || state === PlanState.Checking;
  };

  const checkStatus = (spec: PlanSpec): Promise<number> => runStatus(deps.run, spec, getEnv());

  const leaveOne = (spec: PlanSpec, env: NodeJS.ProcessEnv): Promise<number> => confirmLeave(deps.run, spec, env);

  const rowAfterLeave = (agent: string, spec: PlanSpec, exitCode: number): PlanRow => {
    if (exitCode === EXIT_OK) {
      return baseRow(agent, spec);
    }

    return { ...baseRow(agent, spec), state: PlanState.Failed, problem: SIGN_OUT_FAILED_PROBLEM };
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

        rows.set(agent, baseRow(agent, spec));
        continue;
      }

      const gen = bumpGen(agent);
      let exitCode = -1;

      try {
        exitCode = await deps.run(spec.status.command, [...spec.status.args], env);
      } catch {
        exitCode = -1;
      }

      if (generations.get(agent) !== gen || isBusy(agent)) {
        continue;
      }

      if (exitCode === EXIT_OK && ownerStore.read() === null) {
        await deps.endAgents?.([agent]);
        const leaveCode = await leaveOne(spec, env);

        if (generations.get(agent) !== gen || isBusy(agent)) {
          continue;
        }

        if (leaveCode !== EXIT_OK) {
          signOutFailed = true;
        }

        rows.set(agent, rowAfterLeave(agent, spec, leaveCode));
        continue;
      }

      rows.set(agent, {
        ...baseRow(agent, spec),
        state: exitCode === EXIT_OK ? PlanState.In : PlanState.Out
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

    const exitCode = await checkStatus(spec);

    if (generations.get(agent) !== gen || attempts.has(agent)) {
      return;
    }

    if (exitCode === EXIT_OK) {
      setRow(agent, { ...baseRow(agent, spec), state: PlanState.In });
      return;
    }

    setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem: SIGN_IN_FAILED_PROBLEM });
  };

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

    if (!spec || !isOffered(agent)) {
      return;
    }

    if (deps.othersWriting?.(actorId ?? '')) {
      setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem: NOT_ALONE_PROBLEM });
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
        setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem: PROGRAM_MISSING_PROBLEM });
        return;
      }

      setRow(agent, { ...baseRow(agent, spec), state: PlanState.Opening });
      const installCode = await installProgram(agent, spec, gen, env);

      if (stopped || generations.get(agent) !== gen) {
        return;
      }

      if (installCode !== EXIT_OK) {
        const problem = installCode === EXIT_TIMEOUT ? INSTALL_TIMED_OUT_PROBLEM : INSTALL_FAILED_PROBLEM;
        setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem });
        return;
      }

      if (deps.othersWriting?.(actorId ?? '') || (actorId && ownerStore.read() !== actorId)) {
        setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem: NOT_ALONE_PROBLEM });
        return;
      }
    }

    let proc: PlanProc;

    try {
      proc = deps.spawn(spec.command, [...spec.args], getEnv());
    } catch {
      setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem: START_FAILED_PROBLEM });
      return;
    }

    nextAttemptId += 1;

    const attempt: Attempt = {
      id: nextAttemptId,
      proc,
      timer: { cancel: () => undefined },
      buffer: '',
      active: true,
      deadline: deps.now() + SIGN_IN_TIMEOUT_MS
    };

    attempts.set(agent, attempt);
    attempt.timer = deps.setTimer(() => failAttempt(agent, spec, attempt, TIMED_OUT_PROBLEM), SIGN_IN_TIMEOUT_MS);

    setRow(agent, { ...baseRow(agent, spec), state: PlanState.Opening });

    proc.onData((chunk) => handleData(agent, spec, attempt, chunk));
    proc.onError(() => failAttempt(agent, spec, attempt, START_FAILED_PROBLEM));
    proc.onExit(() => void handleExit(agent, spec, attempt));
  };

  const code = (agent: string, text: string): void => {
    const spec = PLAN_SPECS[agent as AcpId];
    const row = rows.get(agent);
    const attempt = attempts.get(agent);

    if (!spec || !row || !attempt || !attempt.active) {
      return;
    }

    if (spec.way !== PlanWay.PasteCode || row.state !== PlanState.Waiting) {
      return;
    }

    const trimmed = text.trim();

    if (!PASTE_CODE_PATTERN.test(trimmed)) {
      setRow(agent, { ...row, problem: INVALID_CODE_PROBLEM });
      return;
    }

    setRow(agent, { ...row, state: PlanState.Checking, problem: null });
    attempt.proc.write(`${trimmed}\n`);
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
      setRow(agent, baseRow(agent, spec));
    }
  };

  const leave = async (agent: string): Promise<void> => {
    const spec = PLAN_SPECS[agent as AcpId];

    if (!spec) {
      return;
    }

    stopActive(agent);
    const gen = bumpGen(agent);
    await deps.endAgents?.([agent]);
    const exitCode = await leaveOne(spec, getEnv());

    if (generations.get(agent) !== gen || attempts.has(agent)) {
      return;
    }

    setRow(agent, rowAfterLeave(agent, spec, exitCode));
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
      if (!isAvailable(spec, env)) {
        continue;
      }

      const gen = bumpGen(agent);
      const exitCode = await leaveOne(spec, env);

      if (generations.get(agent) !== gen || attempts.has(agent)) {
        continue;
      }

      if (exitCode !== EXIT_OK) {
        anyFailed = true;
      }

      rows.set(agent, rowAfterLeave(agent, spec, exitCode));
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
