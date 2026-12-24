import { execFile } from 'node:child_process';

export enum Output {
  Text = 'text',
  Base64 = 'base64'
}

export type GitOptions = { env?: Record<string, string>; input?: string; output?: Output };

export type Git = (args: string[], options?: GitOptions) => Promise<string>;

const MAX_OUTPUT_BYTES = 200_000_000;

export function gitAt(cwd: string): Git {
  return (args, { env = {}, input, output = Output.Text } = {}) =>
    new Promise((resolve, reject) => {
      const child = execFile('git', args, { cwd, env: { ...process.env, ...env }, maxBuffer: MAX_OUTPUT_BYTES, encoding: 'buffer' }, (error, stdout) => (error ? reject(error) : resolve(stdout.toString(output === Output.Base64 ? 'base64' : 'utf8'))));
      if (input !== undefined) {
        child.stdin?.end(input);
      }
    });
}
