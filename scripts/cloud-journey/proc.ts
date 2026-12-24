import { spawn, type ChildProcess } from 'node:child_process';
import { closeSync, openSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { LOGS } from './paths';

const STOP_GRACE_MS = 4000;
const TAIL_LINES = 40;
const POLL_MS = 500;

const owned = new Map<string, ChildProcess>();

export const TOOL_PATH = `${process.env.PATH}:${join(homedir(), '.orbstack/bin')}:/opt/homebrew/bin`;

export const logOf = (name: string): string => join(LOGS, `${name}.log`);

export function startOwned(name: string, command: string, args: string[], options: { cwd: string; env?: Record<string, string> }): ChildProcess {
  const out = openSync(logOf(name), 'w');
  const child = spawn(command, args, { cwd: options.cwd, env: { ...process.env, PATH: TOOL_PATH, ...options.env }, stdio: ['ignore', out, out], detached: true });
  closeSync(out);
  owned.set(name, child);

  return child;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function waitFor(what: string, check: () => Promise<boolean>, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check().catch(() => false)) {
      return;
    }
    await sleep(POLL_MS);
  }

  throw new Error(`${what} did not come up in ${Math.round(timeoutMs / 1000)} s\n${tailOf(what)}`);
}

export function tailOf(name: string, lines = TAIL_LINES): string {
  try {
    return readFileSync(logOf(name), 'utf8').split('\n').slice(-lines).join('\n');
  } catch {
    return `(no log for ${name})`;
  }
}

export async function stopOne(name: string): Promise<void> {
  const child = owned.get(name);
  if (!child || child.exitCode !== null) {
    return;
  }

  const group = child.pid ? -child.pid : null;
  const signal = (kind: NodeJS.Signals): void => {
    try {
      group === null ? child.kill(kind) : process.kill(group, kind);
    } catch {
      return;
    }
  };
  signal('SIGTERM');
  await Promise.race([new Promise((resolve) => child.once('exit', resolve)), sleep(STOP_GRACE_MS)]);
  signal('SIGKILL');
  owned.delete(name);
}

export const stopAll = async (): Promise<void> => {
  await Promise.all([...owned.keys()].map(stopOne));
};
