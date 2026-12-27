import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { ADAPTED, adapterHome, adapterOf, type AcpId } from './acp-agents';
import type { Launch } from './agent-session';
import { due, locked, newest, retained, type SdkState } from './sdk-update';
import { atLeast } from './versions';
import { badKey, pathDirs, findOwnCli, primeOwnCli, usableOwn, type OwnCli, type OwnCliSpec } from './own-cli';

export const NPM_MISSING = 'npm was not found. Install Node.js from nodejs.org, then retry.';
export const OFFLINE = 'Could not reach npm. Check your connection, then retry.';

const READY_MARKER = '.feega-ready';
const BAD_FILE = 'own-cli-bad.json';
const SDK_FILE = 'sdk-state.json';
const LOCK_FILE = 'sdk-update.lock';
const CLAIM_SUFFIX = '.install.json';
const CLAIM_POLL_MS = 200;
const KEPT_FILE = /\.(json|lock)$/;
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
  update?: (id: AcpId) => Promise<boolean>;
};

export type Runtime = ({ kind: 'own' } & OwnCli) | { kind: 'private' };

export type NodeRuntime = { command: string; env: Record<string, string> };

export type AdapterDeps = { dir: string; node: NodeRuntime; npm: (args: string[]) => Promise<void>; own?: (spec: OwnCliSpec) => OwnCli | null; smoke?: (launch: Launch) => Promise<boolean>; published?: (pkg: string) => Promise<string[]>; bundledCli?: (pkg: string, version: string) => Promise<string | null>; now?: () => number; updates?: () => boolean };

export const ownFromPath = (spec: OwnCliSpec): OwnCli | null => findOwnCli(spec, pathDirs(process.env.PATH));

export const primeOwnClis = async (): Promise<void> => {
  await Promise.all(ADAPTED.flatMap((id) => adapterOf(id)?.own ?? []).map((spec) => primeOwnCli(spec, pathDirs(process.env.PATH))));
};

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

const npmView = (spec: string, field: string): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const child = spawn('npm', ['view', spec, field, '--json', ...NPM_FLAGS], { stdio: ['ignore', 'pipe', 'ignore'], shell: process.platform === 'win32' });
    let out = '';
    child.stdout.on('data', (chunk) => (out += String(chunk)));
    child.on('error', reject);
    child.on('close', (code) => {
      try {
        code === 0 ? resolve(JSON.parse(out)) : reject(new Error(OFFLINE));
      } catch (error) {
        reject(error);
      }
    });
  });

export const npmVersions = (pkg: string): Promise<string[]> => npmView(pkg, 'versions') as Promise<string[]>;

export const npmBundledCli = async (pkg: string, version: string): Promise<string | null> => {
  const found = await npmView(`${pkg}@${version}`, 'claudeCodeVersion');

  return typeof found === 'string' ? found : null;
};

const running = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

const abandoned = (claim: string): boolean => {
  try {
    return !running(Number(readFileSync(claim, 'utf8'))) || !locked(statSync(claim).mtimeMs, Date.now());
  } catch {
    return false;
  }
};

const claimed = async (claim: string): Promise<() => void> => {
  for (;;) {
    try {
      writeFileSync(claim, String(process.pid), { flag: 'wx' });

      return () => rmSync(claim, { force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error;
      }
    }
    if (abandoned(claim)) {
      rmSync(claim, { force: true });
      continue;
    }
    await wait(CLAIM_POLL_MS);
  }
};

export const adapters = ({ dir, node, npm, own = ownFromPath, smoke, published, bundledCli, now = Date.now, updates = () => true }: AdapterDeps): Adapters => {
  const installing = new Map<AcpId, Promise<void>>();

  const spec = (id: AcpId) => {
    const found = adapterOf(id);
    if (!found) {
      throw new Error(`${id} has no adapter`);
    }
    return found;
  };

  const statePath = join(dir, SDK_FILE);

  const states = (): Record<string, SdkState> => {
    try {
      return JSON.parse(readFileSync(statePath, 'utf8')) as Record<string, SdkState>;
    } catch {
      return {};
    }
  };

  const save = (id: AcpId, state: SdkState) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(statePath, JSON.stringify({ ...states(), [id]: state }));
  };

  const checked = new Map<AcpId, number>();

  const lockPath = join(dir, LOCK_FILE);

  const lockedAt = (): number | null => {
    try {
      return Number(readFileSync(lockPath, 'utf8'));
    } catch {
      return null;
    }
  };

  const sdkPkg = (id: AcpId): string | null => Object.keys(spec(id).overrides ?? {})[0] ?? null;

  const overridesOf = (id: AcpId, sdk?: string): Record<string, string> | undefined => {
    const { overrides } = spec(id);
    const pkg = sdkPkg(id);
    const chosen = sdk ?? states()[id]?.current;

    return overrides && pkg && chosen ? { ...overrides, [pkg]: chosen } : overrides;
  };

  const folderFor = (id: AcpId, overrides = overridesOf(id)): string => {
    const { pkg, version } = spec(id);
    const pins = Object.values(overrides ?? {}).map((pin) => `+${pin}`).join('');
    return `${pkg.replace('/', '__')}@${version}${pins}`;
  };

  const folderOf = (id: AcpId): string => folderFor(id);

  const prefixOf = (id: AcpId, overrides = overridesOf(id)): string => join(dir, folderFor(id, overrides));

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
    const pinned = new Set(ADAPTED.flatMap((id) => [folderOf(id), ...retained(states()[id] ?? {}).map((sdk) => folderFor(id, overridesOf(id, sdk)))]));
    readdirSync(dir)
      .filter((name) => !pinned.has(name) && !KEPT_FILE.test(name))
      .forEach((name) => rmSync(join(dir, name), { recursive: true, force: true }));
  };

  const put = async (id: AcpId, mode: typeof LEAN | typeof FULL, overrides = overridesOf(id)) => {
    const prefix = prefixOf(id, overrides);
    rmSync(prefix, { recursive: true, force: true });
    const { pkg, version } = spec(id);
    mkdirSync(prefix, { recursive: true });
    writeFileSync(join(prefix, 'package.json'), JSON.stringify({ name: 'feega-adapter', private: true, dependencies: { [pkg]: version }, ...(overrides && { overrides }) }));
    await npm(['install', '--prefix', realpathSync(prefix), ...NPM_FLAGS, ...(mode === LEAN ? [NO_BINARY_FLAG] : [])]);
    writeFileSync(join(prefix, READY_MARKER), mode);
  };

  const run = async (id: AcpId) => {
    mkdirSync(dir, { recursive: true });
    const release = await claimed(`${prefixOf(id)}${CLAIM_SUFFIX}`);
    try {
      if (!ready(id)) {
        await download(id);
      }
    } finally {
      release();
    }
  };

  const download = async (id: AcpId) => {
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
    const current = installing.get(id) ?? run(id).finally(() => installing.delete(id));
    installing.set(id, current);
    return current;
  };

  function launch(id: AcpId, overrides = overridesOf(id)): Launch {
    const root = join(prefixOf(id, overrides), 'node_modules', spec(id).pkg);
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

  const update = async (id: AcpId): Promise<boolean> => {
    const pkg = sdkPkg(id);
    const state = states()[id] ?? {};
    if (!pkg || !published || !due(checked.get(id), now(), updates()) || locked(lockedAt(), now())) {
      return false;
    }
    checked.set(id, now());
    let candidate: string | null = null;
    mkdirSync(dir, { recursive: true });
    writeFileSync(lockPath, String(now()));
    try {
      const target = newest(await published(pkg), spec(id).overrides?.[pkg] ?? '');
      const cli = usable(id);
      const bundled = target && cli && bundledCli ? await bundledCli(pkg, target) : null;
      const ownIsNewest = cli && bundled !== null && atLeast(cli.version, bundled);
      if (!target || target === state.current || ownIsNewest || !ready(id)) {
        return false;
      }
      const overrides = overridesOf(id, target);
      candidate = prefixOf(id, overrides);
      await put(id, FULL, overrides);
      if (smoke && !(await smoke(launch(id, overrides)))) {
        rmSync(prefixOf(id, overrides), { recursive: true, force: true });
        return false;
      }
      save(id, { current: target, previous: state.current ?? spec(id).overrides?.[pkg] });
      prune();

      return true;
    } catch {
      if (candidate) {
        rmSync(candidate, { recursive: true, force: true });
      }

      return false;
    } finally {
      rmSync(lockPath, { force: true });
    }
  };

  return {
    ready: (id) => ready(adapterHome(id)),
    install: (id) => install(adapterHome(id)),
    launch: (id) => launch(adapterHome(id)),
    runtime: (id) => runtime(adapterHome(id)),
    update: (id) => update(adapterHome(id))
  };
};
