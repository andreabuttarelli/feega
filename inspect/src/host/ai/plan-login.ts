import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { CLOUD_SANDBOX_HOST, HOST_ENV } from '../../sources';
import { feegaHome } from '../feega-home';
import { killTree } from '../process-tree';
import { NAMES_ENV } from '../redact';
import { envOpenCodeKeyStore } from './opencode-key';

type PlanCommand = { command: string; args: string[] };

type ProgramLogout = {
  command: string;
  status: PlanCommand;
  leave: PlanCommand;
};

const PROGRAM_LOGOUTS: readonly ProgramLogout[] = [
  { command: 'claude', status: { command: 'claude', args: ['auth', 'status'] }, leave: { command: 'claude', args: ['auth', 'logout'] } },
  { command: 'codex', status: { command: 'codex', args: ['login', 'status'] }, leave: { command: 'codex', args: ['logout'] } },
  { command: 'agy', status: { command: 'agy', args: ['login', '--status'] }, leave: { command: 'agy', args: ['logout'] } }
];

const PLAN_OWNER_FILE = join('.config', 'feega', 'plan-owner.json');
const WINDOWS_EXTS = ['', '.cmd', '.exe', '.bat'];
const STRIPPED_PREFIXES = ['ANTHROPIC_', 'OPENAI_', 'CLAUDE_CODE_', 'FEEGA_', 'OPENCODE_'];
const STRIPPED_KEYS = new Set(['GEMINI_API_KEY', 'GOOGLE_API_KEY']);
const KEPT_KEYS = new Set(['PATH', 'HOME', 'USER', 'SHELL', 'LANG', 'TMPDIR']);
const BROWSER_NOOP = '/bin/true';
const RUN_TIMEOUT_MS = 20 * 1000;
const EXIT_OK = 0;

export type PlanRun = (command: string, args: string[], env: NodeJS.ProcessEnv) => Promise<number>;

export type PlanOwnerStore = {
  read: () => string | null;
  write: (userId: string) => void;
  clear: () => void;
};

export type ClearOffDeps = {
  isCloud: boolean;
  owner: PlanOwnerStore;
  run: PlanRun;
  env?: () => NodeJS.ProcessEnv;
  hasCommand?: (command: string, env: NodeJS.ProcessEnv) => boolean;
};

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

const onCloudHost = (): boolean => process.env[HOST_ENV] === CLOUD_SANDBOX_HOST;

async function runStatus(run: PlanRun, status: PlanCommand, env: NodeJS.ProcessEnv): Promise<number> {
  try {
    return await run(status.command, [...status.args], env);
  } catch {
    return -1;
  }
}

async function confirmLeave(run: PlanRun, entry: ProgramLogout, env: NodeJS.ProcessEnv): Promise<boolean> {
  let exitCode = -1;

  try {
    exitCode = await run(entry.leave.command, [...entry.leave.args], env);
  } catch {
    exitCode = -1;
  }

  if (exitCode === EXIT_OK) {
    return true;
  }

  return (await runStatus(run, entry.status, env)) > EXIT_OK;
}

export async function clearPlansIfOff(deps: ClearOffDeps): Promise<boolean> {
  if (!deps.isCloud || deps.owner.read() === null) {
    return false;
  }

  const env = cleanEnv(deps.env ? deps.env() : process.env);
  const active = deps.env !== undefined || onCloudHost();
  let allConfirmed = true;

  for (const entry of PROGRAM_LOGOUTS) {
    if (deps.hasCommand && !deps.hasCommand(entry.command, env)) {
      continue;
    }

    if (!(await confirmLeave(deps.run, entry, env))) {
      allConfirmed = false;
    }
  }

  if (active) {
    const store = envOpenCodeKeyStore(env);
    if (store && !store.clear()) {
      allConfirmed = false;
    }
  }

  if (!allConfirmed) {
    return false;
  }

  deps.owner.clear();

  return true;
}

export const systemRun: PlanRun = (command, args, env) =>
  new Promise((resolve) => {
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
      resolve(code);
    };

    const timer = setTimeout(() => {
      if (child.pid) {
        killTree(child.pid, 'SIGTERM');
      }
      finish(-1);
    }, RUN_TIMEOUT_MS);

    child.once('error', () => finish(-1));
    child.once('close', (code) => finish(code === EXIT_OK ? EXIT_OK : 1));
  });
