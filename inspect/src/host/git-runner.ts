import { execFile } from 'node:child_process';

const TIMEOUT_MS = 60_000;
const MAX_OUTPUT = 64_000_000;
const NOT_FOUND = 'ENOENT';
const FAILED = 1;
const NO_PROMPT_ENV = { GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' };

export const MISSING = -1;

export type Run = { code: number; out: Buffer; err: string };

export type Runner = {
  run: (cwd: string, args: string[], env?: NodeJS.ProcessEnv, input?: string) => Promise<Run>;
  must: (cwd: string, args: string[], env?: NodeJS.ProcessEnv, input?: string) => Promise<Run>;
  text: (cwd: string, args: string[]) => Promise<string>;
};

export function runnerOf(command: string, base: NodeJS.ProcessEnv = process.env): Runner {
  const run: Runner['run'] = (cwd, args, env = {}, input) =>
    new Promise((resolve) => {
      const child = execFile(command, args, { cwd, env: { ...base, ...NO_PROMPT_ENV, ...env }, encoding: 'buffer', maxBuffer: MAX_OUTPUT, timeout: TIMEOUT_MS }, (error, stdout, stderr) => {
        const code = !error ? 0 : error.code === NOT_FOUND ? MISSING : typeof error.code === 'number' ? error.code : FAILED;
        resolve({ code, out: stdout, err: stderr.toString('utf8') });
      });
      if (input !== undefined) {
        child.stdin?.on('error', () => undefined);
        child.stdin?.end(input);
      }
    });

  const must: Runner['must'] = async (cwd, args, env, input) => {
    const done = await run(cwd, args, env, input);
    if (done.code !== 0) {
      throw new Error(done.err.trim() || `${command} ${args.join(' ')} failed`);
    }

    return done;
  };

  const text: Runner['text'] = async (cwd, args) => (await must(cwd, args)).out.toString('utf8').trim();

  return { run, must, text };
}
