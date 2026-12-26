import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { killTree } from '../../../inspect/src/host/process-tree';
import type { Brought } from '../../../inspect/src/webview/home/bring';

const ADDRESS = /^(?:(?:https?|ssh|git|file):\/\/[^/\s]*\/|[\w.-]+@[\w.-]+:|\/)(?:[^\s]*\/)?([\w.-]+?)(?:\.git)?\/?$/;
const DOTS = /^\.+$/;
const FATAL = /^(?:fatal|error): /;
const NOT_AN_ADDRESS = 'that is not a repository address';
const NO_GIT = 'git is not installed';
const FAILED = 'git could not clone it';

export type RunGit = (args: string[], signal?: AbortSignal, onLine?: (line: string) => void) => Promise<void>;

export const cloneTarget = (url: string, base: string): string | null => {
  const name = url.trim().match(ADDRESS)?.[1];

  return name && !DOTS.test(name) ? join(base, name) : null;
};

export const cloneRepo = async (url: string, base: string, run: RunGit, exists: (dir: string) => boolean): Promise<Brought> => {
  const dir = cloneTarget(url, base);
  if (!dir) {
    return { ok: false, reason: NOT_AN_ADDRESS };
  }
  if (exists(dir)) {
    return { ok: true, dir };
  }
  try {
    await run(['clone', '--progress', '--', url.trim(), dir]);
  } catch (error) {
    await rm(dir, { recursive: true, force: true });

    return { ok: false, reason: (error as Error).message };
  }

  return { ok: true, dir };
};

export const runGit: RunGit = (args, signal, onLine) =>
  new Promise((done, fail) => {
    const child = spawn('git', args, { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, detached: process.platform !== 'win32' });
    let fatal = FAILED;
    const stop = () => {
      if (child.pid) {
        killTree(child.pid, 'SIGTERM');
      }
    };
    process.once('exit', stop);
    signal?.addEventListener('abort', stop);
    signal?.aborted && stop();
    child.stderr.on('data', (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split(/[\r\n]+/).filter(Boolean)) {
        fatal = fatal === FAILED && FATAL.test(line) ? line.replace(FATAL, '') : fatal;
        onLine?.(line);
      }
    });
    child.on('error', () => fail(new Error(NO_GIT)));
    child.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      process.removeListener('exit', stop);
      code === 0 && !signal?.aborted ? done() : fail(new Error(fatal));
    });
  });
