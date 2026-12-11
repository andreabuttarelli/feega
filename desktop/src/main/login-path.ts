import { execFile } from 'node:child_process';
import { realPorts, withToolBins, mergePaths, type ListDir } from '../../../packages/dev-run/src/tool-path';

const SHELL_TIMEOUT_MS = 15000;
const PATH_LIST = /^[^\s:][^\s]*$/;
const UNIX_PLATFORMS = new Set(['darwin', 'linux']);

export type RunShell = (shell: string, args: string[]) => Promise<string>;

export type Exists = (dir: string) => boolean;

export type LoginPathPorts = { platform: string; env: NodeJS.ProcessEnv; run: RunShell; list?: ListDir; exists?: Exists };

export const pathFromShellOutput = (output: string): string | null => {
  const last = output.trim().split('\n').at(-1)?.trim() ?? '';
  return PATH_LIST.test(last) && last.includes('/') ? last : null;
};

export const runShell: RunShell = (shell, args) =>
  new Promise((resolve, reject) => {
    execFile(shell, args, { timeout: SHELL_TIMEOUT_MS }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
  });

export async function readLoginPath({ platform, env, run, list = realPorts.list, exists = realPorts.exists }: LoginPathPorts): Promise<void> {
  const shell = env.SHELL;
  if (!UNIX_PLATFORMS.has(platform) || !shell) {
    return;
  }

  const output = await run(shell, ['-ilc', 'echo $PATH']).catch(() => '');
  const login = pathFromShellOutput(output);
  if (login) {
    env.PATH = mergePaths(login, env.PATH ?? '');
  }

  env.PATH = withToolBins(env, { platform, list, exists }).PATH;
}
