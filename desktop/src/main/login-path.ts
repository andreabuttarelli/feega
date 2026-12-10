import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const SHELL_TIMEOUT_MS = 15000;
const NVM_VERSIONS = '.nvm/versions/node';
const STATIC_BINS = ['.volta/bin', '.local/share/fnm/aliases/default/bin', '.asdf/shims', '.nodenv/shims'];
const VERSION_PARTS = /\d+/g;
const SEPARATOR = ':';
const PATH_LIST = /^[^\s:][^\s]*$/;
const UNIX_PLATFORMS = new Set(['darwin', 'linux']);

export type RunShell = (shell: string, args: string[]) => Promise<string>;

export type ListDir = (dir: string) => Promise<string[]>;

export type Exists = (dir: string) => boolean;

export type LoginPathPorts = { platform: string; env: NodeJS.ProcessEnv; run: RunShell; list?: ListDir; exists?: Exists };

const listDir: ListDir = async (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

const versionKey = (name: string): number[] => (name.match(VERSION_PARTS) ?? []).map(Number);

const newer = (a: string, b: string): number => {
  const [left, right] = [versionKey(a), versionKey(b)];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (right[i] ?? 0) - (left[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
};

export async function managerBins(home: string, list: ListDir): Promise<string[]> {
  const nvmRoot = `${home}/${NVM_VERSIONS}`;
  const latest = (await list(nvmRoot)).sort(newer)[0];
  const nvm = latest ? [`${nvmRoot}/${latest}/bin`] : [];
  return [...nvm, ...STATIC_BINS.map((bin) => `${home}/${bin}`)];
}

export const pathFromShellOutput = (output: string): string | null => {
  const last = output.trim().split('\n').at(-1)?.trim() ?? '';
  return PATH_LIST.test(last) && last.includes('/') ? last : null;
};

export const mergePaths = (first: string, second: string): string => [...new Set([...first.split(SEPARATOR), ...second.split(SEPARATOR)])].filter(Boolean).join(SEPARATOR);

export const runShell: RunShell = (shell, args) =>
  new Promise((resolve, reject) => {
    execFile(shell, args, { timeout: SHELL_TIMEOUT_MS }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
  });

export async function readLoginPath({ platform, env, run, list = listDir, exists = existsSync }: LoginPathPorts): Promise<void> {
  const shell = env.SHELL;
  if (!UNIX_PLATFORMS.has(platform) || !shell) {
    return;
  }

  const output = await run(shell, ['-ilc', 'echo $PATH']).catch(() => '');
  const login = pathFromShellOutput(output);
  if (login) {
    env.PATH = mergePaths(login, env.PATH ?? '');
    return;
  }

  const home = env.HOME;
  if (!home) {
    return;
  }

  const found = (await managerBins(home, list)).filter((bin) => bin.startsWith(`${home}/${NVM_VERSIONS}/`) || exists(bin));
  env.PATH = mergePaths(found.join(SEPARATOR), env.PATH ?? '');
}
