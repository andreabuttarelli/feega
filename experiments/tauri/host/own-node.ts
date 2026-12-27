import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { runTool } from '../../../desktop/src/main/node-check';
import { GETTING, NodeTrouble, OWN_NODE_ENV, THEIRS, Trouble, getNode, ownBin, releaseHere, type Release } from '../../../inspect/src/host/own-node';
import { nodeSupported } from '../../../npx/src/node-version';
import { mergePaths } from '../../../packages/dev-run/src/tool-path';

type Keeper = { data: string; standIn: string; fresh: Promise<void>; env?: NodeJS.ProcessEnv; release?: Release; get?: typeof getNode; log?: (event: string, data: unknown) => void; retry?: Record<Trouble, number | null> };

const VERSIONS_IN: [folder: string, bin: string][] = [
  ['.nvm/versions/node', 'bin'],
  ['.local/share/fnm/node-versions', 'installation/bin'],
  ['Library/Application Support/fnm/node-versions', 'installation/bin'],
  ['.fnm/node-versions', 'installation/bin'],
  ['.volta/tools/image/node', 'bin'],
  ['.asdf/installs/nodejs', 'bin'],
  ['.local/share/mise/installs/node', 'bin'],
  ['.nodenv/versions', 'bin']
];

const RETRY_MS: Record<Trouble, number | null> = {
  [Trouble.Offline]: 30_000,
  [Trouble.Cut]: 300_000,
  [Trouble.Damaged]: null,
  [Trouble.TooOld]: 30_000
};

const LOOK_AT_MOST_MS = 1000;
const LSOF = '/usr/sbin/lsof';
const LSOF_MS = 10_000;
const NOBODY = 1;

const namesIn = (folder: string): string[] => {
  try {
    return readdirSync(folder);
  } catch {
    return [];
  }
};

const holdsNode = (bin: string) => existsSync(join(bin, 'node'));

function installedNode(home: string | undefined): string | null {
  if (!home) {
    return null;
  }
  const kept = VERSIONS_IN.flatMap(([folder, bin]) => namesIn(join(home, folder)).map((name) => ({ version: name.replace(/^v/, ''), bin: join(home, folder, name, bin) })));
  const usable = kept.filter(({ version, bin }) => nodeSupported(version) && holdsNode(bin));

  return usable.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0]?.bin ?? null;
}

const versionIn = (bin: string) => runTool(join(bin, 'node')).then((said) => said.trim(), () => '');

async function arrange(env: NodeJS.ProcessEnv, own: string, standIn: string): Promise<string | null> {
  const dirs = (env.PATH ?? '').split(delimiter).filter((dir) => dir && dir !== own && dir !== standIn);
  const [first, ...others] = dirs.filter(holdsNode);
  const version = first ? await versionIn(first) : '';
  const settle = (path: string) => (env.PATH = mergePaths(path, standIn, delimiter));
  if (nodeSupported(version)) {
    settle(dirs.join(delimiter));
    return first;
  }

  const versions = await Promise.all(others.map(versionIn));
  const theirs = others.find((_, at) => nodeSupported(versions[at])) ?? installedNode(env.HOME);
  const bin = theirs ?? own;
  const beforeTheirs = Boolean(first) && (version !== '' || !theirs);
  settle(beforeTheirs ? mergePaths(bin, dirs.join(delimiter), delimiter) : mergePaths(dirs.join(delimiter), bin, delimiter));

  return theirs;
}

const unused = (folder: string) =>
  new Promise<boolean>((resolve) => {
    execFile(LSOF, ['-t', join(folder, 'bin/node')], { timeout: LSOF_MS, killSignal: 'SIGKILL' }, (error, stdout) => resolve(!existsSync(join(folder, 'bin/node')) || (error?.code === NOBODY && !stdout.trim())));
  });

async function sweep(home: string, { version }: Release): Promise<void> {
  const kept = new Set([version, GETTING, THEIRS]);
  for (const name of (await readdir(home)).filter((one) => !kept.has(one))) {
    if (await unused(join(home, name))) {
      await rm(join(home, name), { recursive: true, force: true });
    }
  }
}

export function nodeKeeper({ data, standIn, fresh, env = process.env, release = releaseHere(), get = getNode, log = () => undefined, retry = RETRY_MS }: Keeper): { settled: Promise<unknown>; kept: Promise<void> } {
  if (!release) {
    return { settled: Promise.resolve(), kept: Promise.resolve() };
  }

  const home = join(data, 'node');
  const own = ownBin(home, release);
  env[OWN_NODE_ENV] = home;

  const look = async () => {
    const theirs = await arrange(env, own, standIn);
    await mkdir(home, { recursive: true });
    await (theirs ? writeFile(join(home, THEIRS), theirs) : rm(join(home, THEIRS), { force: true }));

    return theirs;
  };

  const decide = async () => {
    await fresh;

    return look();
  };

  const keep = async () => {
    if (await settled) {
      await decide();
      return;
    }
    let last: Trouble | null = null;
    for (;;) {
      const trouble = await get({ home, release, decide }).then(() => null, (error) => (error instanceof NodeTrouble ? error.trouble : Trouble.Cut));
      if (trouble === null) {
        break;
      }
      trouble !== last && log('node-not-got', { trouble });
      last = trouble;
      const wait = retry[trouble];
      if (wait === null) {
        return;
      }
      await sleep(wait, undefined, { ref: false });
    }
    await decide();
    await sweep(home, release);
  };

  const settled = look().catch(() => null);

  return { settled: Promise.race([settled, sleep(LOOK_AT_MOST_MS)]), kept: keep().catch((error) => log('node-not-got', { why: String(error) })) };
}
