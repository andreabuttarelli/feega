import { execFile } from 'node:child_process';

export type GitOptions = { env?: Record<string, string>; input?: string };

export type Git = (args: string[], options?: GitOptions) => Promise<string>;

const MAX_OUTPUT_BYTES = 200_000_000;

export function gitAt(cwd: string): Git {
  return (args, { env = {}, input } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile('git', args, { cwd, env: { ...process.env, ...env }, maxBuffer: MAX_OUTPUT_BYTES, encoding: 'utf8' }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
      if (input !== undefined) {
        child.stdin?.end(input);
      }
    });
}
