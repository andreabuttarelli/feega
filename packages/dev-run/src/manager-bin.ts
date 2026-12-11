import { pathKeyOf, type ToolPorts } from './tool-path';

const NPX = 'npx';
const COREPACK = 'corepack';
const NO_PROMPT = { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' };
const WINDOWS_EXTENSIONS = ['.cmd', '.exe', '.bat', '.com'];

type Tool = { corepack: boolean; npx: string | null; install: string };

const TOOLS: Record<string, Tool> = {
  pnpm: { corepack: true, npx: 'pnpm@latest', install: 'npm install -g pnpm' },
  yarn: { corepack: true, npx: 'yarn@1', install: 'npm install -g yarn' },
  bun: { corepack: false, npx: 'bun@latest', install: 'npm install -g bun' },
  npm: { corepack: false, npx: null, install: 'Node.js from https://nodejs.org' },
  [NPX]: { corepack: false, npx: null, install: 'Node.js from https://nodejs.org' }
};

export type Resolved = { argv: string[]; env: Record<string, string> } | { absent: string };

export const installHint = (tool: string): string => TOOLS[tool]?.install ?? tool;

export function binOnPath(bin: string, env: NodeJS.ProcessEnv, ports: ToolPorts): boolean {
  const windows = ports.platform === 'win32';
  const [separator, slash, extensions] = windows ? [';', '\\', WINDOWS_EXTENSIONS] : [':', '/', ['']];
  const dirs = (env[pathKeyOf(env)] ?? '').split(separator).filter(Boolean);

  return dirs.some((dir) => extensions.some((extension) => ports.exists(`${dir}${slash}${bin}${extension}`)));
}

export function resolveBin(argv: string[], env: NodeJS.ProcessEnv, ports: ToolPorts): Resolved {
  const [tool, ...rest] = argv;
  const row = TOOLS[tool];
  if (!row || binOnPath(tool, env, ports)) {
    return { argv, env: {} };
  }
  if (row.npx && binOnPath(NPX, env, ports)) {
    return { argv: [NPX, '-y', row.npx, ...rest], env: {} };
  }
  if (row.corepack && binOnPath(COREPACK, env, ports)) {
    return { argv: [COREPACK, tool, ...rest], env: NO_PROMPT };
  }

  return { absent: tool };
}
