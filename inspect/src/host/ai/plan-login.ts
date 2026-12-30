import { execFile, spawn } from 'node:child_process';
import { PlanState, PlanWay, type PlanRow } from '../../plan-login';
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
};

export const PLAN_SPECS: Partial<Record<AcpId, PlanSpec>> = {
  [AcpId.Claude]: {
    label: 'Claude',
    command: 'claude',
    args: ['auth', 'login', '--claudeai'],
    way: PlanWay.PasteCode,
    status: { command: 'claude', args: ['auth', 'status'] },
    leave: { command: 'claude', args: ['auth', 'logout'] },
    hosts: ['claude.ai', 'claude.com', 'platform.claude.com']
  },
  [AcpId.Codex]: {
    label: 'Codex',
    command: 'codex',
    args: ['login', '--device-auth'],
    way: PlanWay.ShowCode,
    status: { command: 'codex', args: ['login', 'status'] },
    leave: { command: 'codex', args: ['logout'] },
    hosts: ['auth.openai.com']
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

export type PlanRun = (command: string, args: string[], env: NodeJS.ProcessEnv) => Promise<number>;

export type PlanSpawn = (command: string, args: string[], env: NodeJS.ProcessEnv) => PlanProc;

export type PlanTimer = { cancel: () => void };

export type PlanLoginDeps = {
  spawn: PlanSpawn;
  run: PlanRun;
  post: (rows: PlanRow[]) => void;
  now: () => number;
  setTimer: (fn: () => void, ms: number) => PlanTimer;
  env?: () => NodeJS.ProcessEnv;
};

export type PlanLogins = {
  list: () => Promise<PlanRow[]>;
  start: (agent: string) => Promise<void>;
  code: (agent: string, text: string) => void;
  cancel: (agent: string) => void;
  leave: (agent: string) => Promise<void>;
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

function specEntries(): [string, PlanSpec][] {
  return Object.entries(PLAN_SPECS).filter((entry): entry is [string, PlanSpec] => entry[1] !== undefined);
}

export function planLogins(deps: PlanLoginDeps): PlanLogins {
  const rows = new Map<string, PlanRow>();
  const attempts = new Map<string, Attempt>();
  const generations = new Map<string, number>();
  let nextAttemptId = 0;

  for (const [agent, spec] of specEntries()) {
    rows.set(agent, baseRow(agent, spec));
  }

  const snapshot = (): PlanRow[] => [...rows.values()].map((row) => ({ ...row }));

  const publish = (): PlanRow[] => {
    const current = snapshot();
    deps.post(current);

    return current;
  };

  const getEnv = (): NodeJS.ProcessEnv => cleanEnv(deps.env ? deps.env() : process.env);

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

  const checkStatus = async (spec: PlanSpec): Promise<number> => {
    try {
      return await deps.run(spec.status.command, [...spec.status.args], getEnv());
    } catch {
      return -1;
    }
  };

  const list = async (): Promise<PlanRow[]> => {
    const env = getEnv();

    for (const [agent, spec] of specEntries()) {
      if (isBusy(agent)) {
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

  const start = async (agent: string): Promise<void> => {
    const spec = PLAN_SPECS[agent as AcpId];

    if (!spec) {
      return;
    }

    stopActive(agent);
    bumpGen(agent);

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
    const failed = rows.get(agent)?.state === PlanState.Failed;
    stopActive(agent);
    bumpGen(agent);

    if (hadAttempt || isBusy(agent) || failed) {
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
    let exitCode = -1;

    try {
      exitCode = await deps.run(spec.leave.command, [...spec.leave.args], getEnv());
    } catch {
      exitCode = -1;
    }

    if (generations.get(agent) !== gen || attempts.has(agent)) {
      return;
    }

    if (exitCode === EXIT_OK) {
      setRow(agent, baseRow(agent, spec));
      return;
    }

    setRow(agent, { ...baseRow(agent, spec), state: PlanState.Failed, problem: SIGN_OUT_FAILED_PROBLEM });
  };

  const stop = (): void => {
    for (const agent of [...attempts.keys()]) {
      stopActive(agent);
      bumpGen(agent);
    }
  };

  return { list, start, code, cancel, leave, stop };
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

export const systemRun: PlanRun = (command, args, env) =>
  new Promise((resolve) => {
    execFile(command, args, { env }, (error) => {
      resolve(error ? 1 : EXIT_OK);
    });
  });

export const systemTimer = (fn: () => void, ms: number): PlanTimer => {
  const handle = setTimeout(fn, ms);

  return { cancel: () => clearTimeout(handle) };
};
