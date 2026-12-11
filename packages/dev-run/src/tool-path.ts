import { existsSync, readdirSync } from 'node:fs';

export const NVM_VERSIONS = '.nvm/versions/node';
const SYSTEM_BINS = ['/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin'];
const HOME_BINS = ['Library/pnpm', '.local/share/pnpm', '.bun/bin', '.yarn/bin', '.volta/bin', '.local/share/fnm/aliases/default/bin', '.asdf/shims', '.nodenv/shims'];
const WINDOWS_BINS: [string, string][] = [
  ['APPDATA', 'npm'],
  ['LOCALAPPDATA', 'pnpm'],
  ['ProgramFiles', 'nodejs'],
  ['USERPROFILE', '.bun\\bin']
];
const PNPM_HOME = 'PNPM_HOME';
const VERSION_PARTS = /\d+/g;
const PATH_KEY = 'path';
const DEFAULT_PATH_KEY = 'PATH';

export type ListDir = (dir: string) => string[];

export type ToolPorts = { platform: string; list: ListDir; exists: (path: string) => boolean };

type Family = { separator: string; candidates: (env: NodeJS.ProcessEnv, list: ListDir) => string[] };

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

export function managerBins(home: string, list: ListDir): string[] {
  const nvmRoot = `${home}/${NVM_VERSIONS}`;
  const latest = list(nvmRoot).sort(newer)[0];
  const nvm = latest ? [`${nvmRoot}/${latest}/bin`] : [];
  return [...nvm, ...HOME_BINS.map((bin) => `${home}/${bin}`)];
}

const FAMILIES: Record<'posix' | 'win32', Family> = {
  posix: {
    separator: ':',
    candidates: (env, list) => [...SYSTEM_BINS, ...(env[PNPM_HOME] ? [env[PNPM_HOME]] : []), ...(env.HOME ? managerBins(env.HOME, list) : [])]
  },
  win32: {
    separator: ';',
    candidates: (env) => WINDOWS_BINS.flatMap(([name, rel]) => (env[name] ? [`${env[name]}\\${rel}`] : []))
  }
};

const familyOf = (platform: string): Family => (platform === 'win32' ? FAMILIES.win32 : FAMILIES.posix);

export const mergePaths = (first: string, second: string, separator = ':'): string => [...new Set([...first.split(separator), ...second.split(separator)])].filter(Boolean).join(separator);

export const pathKeyOf = (env: NodeJS.ProcessEnv): string => Object.keys(env).find((key) => key.toLowerCase() === PATH_KEY) ?? DEFAULT_PATH_KEY;

const trusted = (bin: string, env: NodeJS.ProcessEnv): boolean => Boolean(env.HOME) && bin.startsWith(`${env.HOME}/${NVM_VERSIONS}/`);

function listDir(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

export const realPorts: ToolPorts = { platform: process.platform, list: listDir, exists: existsSync };

export function withToolBins(env: NodeJS.ProcessEnv, ports: ToolPorts = realPorts): NodeJS.ProcessEnv {
  const { separator, candidates } = familyOf(ports.platform);
  const key = pathKeyOf(env);
  const found = candidates(env, ports.list).filter((bin) => trusted(bin, env) || ports.exists(bin));

  const merged = mergePaths(env[key] ?? '', found.join(separator), separator);

  return merged ? { ...env, [key]: merged } : env;
}
