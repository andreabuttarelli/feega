import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { endWithEngine, killTree } from '../../../inspect/src/host/process-tree';
import { addressOf } from '../../../inspect/src/webview/home/repo-address';
import { Taken, type Brought } from '../../../inspect/src/webview/home/bring';

const FATAL = /^(?:fatal|error): /;
const HIDDEN = '***';
const SECRET = /(\/\/)[^/@\s]+@/g;
const NO_GIT = 'git is not installed';
const FAILED = 'git could not clone it';
const TAKEN = 'there is already a folder with that name';
const EXISTS = 'EEXIST';
const SAFE_CLONE = ['-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always', '-c', 'protocol.ssh.allow=always', 'clone', '--progress', '--'];

const PLAIN: [RegExp, string][] = [
  [/could not read (username|password|from remote)|authentication failed|permission denied|repository .*not found|access denied|error: 40[134]/i, 'it does not exist, or your git has no access to it'],
  [/could not resolve|unable to access|failed to connect|timed out|network is unreachable/i, 'no answer from there. check the address and the network.']
];

export const CLONE_RUNS_CODE = 'Clone it only if you trust its authors. Feega installs its packages and runs its code.';

export type RunGit = (args: string[], signal?: AbortSignal, onLine?: (line: string) => void) => Promise<void>;

const withoutSecrets = (line: string) => line.replace(SECRET, `$1${HIDDEN}@`);

const plainOf = (line: string) => PLAIN.find(([pattern]) => pattern.test(line))?.[1] ?? withoutSecrets(line);

export const cloneRepo = async (typed: string, base: string, taken: Taken, run: RunGit): Promise<Brought> => {
  const address = addressOf(typed);
  if (!address.ok) {
    return address;
  }
  const dir = join(base, address.name);
  try {
    await mkdir(base, { recursive: true });
    await mkdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== EXISTS) {
      return { ok: false, reason: (error as Error).message };
    }

    return taken === Taken.Open ? { ok: true, dir } : { ok: false, reason: `${TAKEN}: ${dir}` };
  }
  try {
    await run([...SAFE_CLONE, address.url, dir]);
  } catch (error) {
    await rm(dir, { recursive: true, force: true });

    return { ok: false, reason: plainOf((error as Error).message) };
  }

  return { ok: true, dir };
};

export const runGit: RunGit = (args, signal, onLine) =>
  new Promise((done, fail) => {
    const child = spawn('git', args, { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, detached: process.platform !== 'win32' });
    endWithEngine(child);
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
        onLine?.(withoutSecrets(line));
      }
    });
    child.on('error', () => fail(new Error(NO_GIT)));
    child.on('close', (code) => {
      signal?.removeEventListener('abort', stop);
      process.removeListener('exit', stop);
      code === 0 && !signal?.aborted ? done() : fail(new Error(fatal));
    });
  });
