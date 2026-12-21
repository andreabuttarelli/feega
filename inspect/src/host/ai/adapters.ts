import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADAPTED, adapterOf, type AcpId } from './acp-agents';
import type { Launch } from './agent-session';
import { badKey, pathDirs, findOwnCli, usableOwn, type OwnCli, type OwnCliSpec } from './own-cli';

export const NPM_MISSING = 'npm was not found. Install Node.js from nodejs.org, then retry.';
export const OFFLINE = 'Could not reach npm. Check your connection, then retry.';

const READY_MARKER = '.feega-ready';
const BAD_FILE = 'own-cli-bad.json';
const LEAN = 'lean';
const FULL = 'full';
const NO_BINARY_FLAG = '--omit=optional';
const NETWORK_CODES = ['ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'ECONNREFUSED', 'ECONNRESET', 'network'];
const NPM_FLAGS = ['--no-audit', '--no-fund', '--no-progress', '--loglevel=error'];

export type Adapters = {
  ready: (id: AcpId) => boolean;
  install: (id: AcpId) => Promise<void>;
  launch: (id: AcpId) => Launch;
  runtime: (id: AcpId) => Runtime;
};

export type Runtime = ({ kind: 'own' } & OwnCli) | { kind: 'private' };

export type NodeRuntime = { command: string; env: Record<string, string> };

export type AdapterDeps = { dir: string; node: NodeRuntime; npm: (args: string[]) => Promise<void>; own?: (spec: OwnCliSpec) => OwnCli | null; smoke?: (launch: Launch) => Promise<boolean> };

export const ownFromPath = (spec: OwnCliSpec): OwnCli | null => findOwnCli(spec, pathDirs(process.env.PATH));

export const explain = (code: number | string | null, stderr: string): string => {
  if (code === 'ENOENT') {
    return NPM_MISSING;
  }
  if (NETWORK_CODES.some((word) => stderr.includes(word))) {
    return OFFLINE;
  }
  const lines = stderr.split('\n').filter((line) => line.trim());
  return lines.at(-1)?.trim() ?? `npm exited with ${code}`;
};

export const runNpm = (args: string[]): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn('npm', args, { stdio: ['ignore', 'ignore', 'pipe'], shell: process.platform === 'win32' });
    let stderr = '';
    child.stderr.on('data', (chunk) => (stderr += String(chunk)));
    child.on('error', (error: NodeJS.ErrnoException) => reject(new Error(explain(error.code ?? null, ''))));
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(explain(code, stderr)))));
  });

export const adapters = ({ dir, node, npm, own = ownFromPath, smoke }: AdapterDeps): Adapters => {
  const installing = new Map<AcpId, Promise<void>>();

  const spec = (id: AcpId) => {
    const found = adapterOf(id);
    if (!found) {
      throw new Error(`${id} has no adapter`);
    }
    return found;
  };

  const folderOf = (id: AcpId): string => {
    const { pkg, version, overrides = {} } = spec(id);
    const pins = Object.values(overrides).map((pin) => `+${pin}`).join('');
    return `${pkg.replace('/', '__')}@${version}${pins}`;
  };

  const prefixOf = (id: AcpId): string => join(dir, folderOf(id));

  const badPath = join(dir, BAD_FILE);

  const bad = (): string[] => {
    try {
      return JSON.parse(readFileSync(badPath, 'utf8')) as string[];
    } catch {
      return [];
    }
  };

  const remember = (cli: OwnCli) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(badPath, JSON.stringify([...bad(), badKey(cli)]));
  };

  const usable = (id: AcpId): OwnCli | null => {
    const spec = adapterOf(id)?.own;

    return spec ? usableOwn(own(spec), spec, bad()) : null;
  };

  const markerOf = (id: AcpId): string | null => {
    const file = join(prefixOf(id), READY_MARKER);

    return existsSync(file) ? readFileSync(file, 'utf8') : null;
  };

  const ready = (id: AcpId): boolean => {
    const marker = markerOf(id);

    return marker !== null && (marker !== LEAN || usable(id) !== null);
  };

  const prune = () => {
    const pinned = new Set(ADAPTED.map(folderOf));
    readdirSync(dir)
      .filter((name) => !pinned.has(name))
      .forEach((name) => rmSync(join(dir, name), { recursive: true, force: true }));
  };

  const put = async (id: AcpId, mode: typeof LEAN | typeof FULL) => {
    rmSync(prefixOf(id), { recursive: true, force: true });
    const { pkg, version, overrides } = spec(id);
    mkdirSync(prefixOf(id), { recursive: true });
    writeFileSync(join(prefixOf(id), 'package.json'), JSON.stringify({ name: 'feega-adapter', private: true, dependencies: { [pkg]: version }, ...(overrides && { overrides }) }));
    await npm(['install', '--prefix', realpathSync(prefixOf(id)), ...NPM_FLAGS, ...(mode === LEAN ? [NO_BINARY_FLAG] : [])]);
    writeFileSync(join(prefixOf(id), READY_MARKER), mode);
  };

  const run = async (id: AcpId) => {
    mkdirSync(dir, { recursive: true });
    prune();
    const cli = usable(id);
    if (!cli) {
      return put(id, FULL);
    }
    await put(id, LEAN);
    if (smoke && !(await smoke(launch(id)))) {
      remember(cli);
      await put(id, FULL);
    }
  };

  const install = (id: AcpId): Promise<void> => {
    const running = installing.get(id) ?? run(id).finally(() => installing.delete(id));
    installing.set(id, running);
    return running;
  };

  function launch(id: AcpId): Launch {
    const root = join(prefixOf(id), 'node_modules', spec(id).pkg);
    const { bin } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { bin: string | Record<string, string> };
    const entry = typeof bin === 'string' ? bin : Object.values(bin)[0];
    const cli = usable(id);
    const own = adapterOf(id)?.own;

    return { command: node.command, args: [join(root, entry)], env: cli && own ? { ...node.env, [own.env]: cli.path } : node.env };
  }

  const runtime = (id: AcpId): Runtime => {
    const cli = usable(id);

    return cli ? { kind: 'own', ...cli } : { kind: 'private' };
  };

  return { ready, install, launch, runtime };
};
