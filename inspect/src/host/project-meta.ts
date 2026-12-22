import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { feegaHome } from './feega-home';

const REPO_SALT = 'feega-repo-v1';
const GITHUB_API = 'https://api.github.com/repos';
const VISIBILITY_TIMEOUT_MS = 3000;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const VISIBILITY_FILE = join('.config', 'feega', 'repo-visibility.json');
const SCP_REMOTE = /^(?:[\w.-]+@)?([\w-]+(?:\.[\w-]+)+):(?!\/\/)(.+)$/;
const GIT_SUFFIX = /\.git$/;
const EDGE_SLASHES = /^\/+|\/+$/g;
const MAJOR = /\d+/;
const COMPONENT_FILE = /\.(tsx|jsx|vue|svelte|astro)$/;

export enum RepoHost {
  Github = 'github',
  Gitlab = 'gitlab',
  Bitbucket = 'bitbucket',
  Other = 'other',
  None = 'none'
}

export enum Visibility {
  Public = 'public',
  Private = 'private',
  Unknown = 'unknown'
}

const HOSTS: [string, RepoHost][] = [
  ['github.com', RepoHost.Github],
  ['gitlab.com', RepoHost.Gitlab],
  ['bitbucket.org', RepoHost.Bitbucket]
];

const LOCKFILES: [string, string][] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lockb', 'bun'],
  ['bun.lock', 'bun'],
  ['package-lock.json', 'npm']
];

const WORKSPACE_MARKERS = ['pnpm-workspace.yaml', 'lerna.json', 'turbo.json', 'nx.json'];

const FRAMEWORK_PACKAGES: Record<string, string> = {
  sveltekit: '@sveltejs/kit',
  nuxt: 'nuxt',
  astro: 'astro',
  'react-router': 'react-router',
  next: 'next',
  gatsby: 'gatsby',
  angular: '@angular/core',
  cra: 'react-scripts',
  vite: 'vite'
};

const SIZE_STEPS: [number, string][] = [
  [50, '<50'],
  [200, '<200'],
  [1000, '<1000']
];

export type Remote = { host: RepoHost; name: string; key: string };

export type RepoIdentity = { host: RepoHost; visibility: Visibility; name: string; hash: string };

export type ProjectDims = { framework_version?: string; package_manager?: string; monorepo: boolean; typescript: boolean; size_bucket?: string; component_bucket?: string };

export type ProjectMeta = { dims: ProjectDims; repo: RepoIdentity | null };

export type ProjectPorts = {
  git: (args: string[]) => Promise<string>;
  readText: (path: string) => Promise<string | null>;
  exists: (path: string) => Promise<boolean>;
  visibilityOf: (name: string) => Promise<Visibility>;
};

export type VisibilityCache = { get: (key: string) => string | undefined; set: (key: string, value: string) => unknown };

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

const hostOf = (hostname: string): RepoHost => HOSTS.find(([suffix]) => hostname === suffix || hostname.endsWith(`.${suffix}`))?.[1] ?? RepoHost.Other;

function locationOf(input: string): { hostname: string; path: string } | null {
  try {
    const url = new URL(input);
    return { hostname: url.hostname.toLowerCase(), path: url.pathname };
  } catch {
    const scp = input.match(SCP_REMOTE);
    return scp ? { hostname: scp[1].toLowerCase(), path: scp[2] } : null;
  }
}

export function remoteOf(input: string): Remote | null {
  const location = locationOf(input.trim());
  if (!location) {
    return null;
  }

  const name = location.path.replace(EDGE_SLASHES, '').replace(GIT_SUFFIX, '');
  if (!name.includes('/')) {
    return null;
  }

  const host = hostOf(location.hostname);
  const own = host === RepoHost.Github ? name.split('/').slice(0, 2).join('/') : name;

  return { host, name: own, key: `${location.hostname}/${own}`.toLowerCase() };
}

const sizeBucket = (count: number) => SIZE_STEPS.find(([limit]) => count < limit)?.[1] ?? '1000+';

async function packageManagerOf({ exists }: ProjectPorts): Promise<string | undefined> {
  for (const [file, manager] of LOCKFILES) {
    if (await exists(file)) {
      return manager;
    }
  }

  return undefined;
}

async function packageJsonOf({ readText }: ProjectPorts): Promise<{ workspaces?: unknown; dependencies?: Record<string, string>; devDependencies?: Record<string, string> }> {
  try {
    return JSON.parse((await readText('package.json')) ?? '{}');
  } catch {
    return {};
  }
}

async function monorepoOf(ports: ProjectPorts, workspaces: unknown): Promise<boolean> {
  if (workspaces) {
    return true;
  }

  const found = await Promise.all(WORKSPACE_MARKERS.map((file) => ports.exists(file)));

  return found.some(Boolean);
}

const frameworkMajor = (pkg: Awaited<ReturnType<typeof packageJsonOf>>, framework: string | null): string | undefined => {
  const name = framework ? FRAMEWORK_PACKAGES[framework] : undefined;
  const range = name ? (pkg.dependencies?.[name] ?? pkg.devDependencies?.[name]) : undefined;

  return range?.match(MAJOR)?.[0];
};

async function sizesOf({ git }: ProjectPorts): Promise<Pick<ProjectDims, 'size_bucket' | 'component_bucket'>> {
  const listing = await git(['ls-files']).catch(() => null);
  if (listing === null) {
    return {};
  }

  const tracked = listing.split('\n').filter(Boolean);

  return { size_bucket: sizeBucket(tracked.length), component_bucket: sizeBucket(tracked.filter((file) => COMPONENT_FILE.test(file)).length) };
}

async function repoOf(ports: ProjectPorts): Promise<RepoIdentity | null> {
  const remote = remoteOf(await ports.git(['remote', 'get-url', 'origin']).catch(() => ''));
  if (!remote) {
    return null;
  }

  const visibility = remote.host === RepoHost.Github ? await ports.visibilityOf(remote.name) : Visibility.Unknown;

  return { host: remote.host, visibility, name: remote.name, hash: sha256(`${REPO_SALT}${remote.key}`) };
}

export async function projectMetaOf(ports: ProjectPorts, framework: string | null): Promise<ProjectMeta> {
  const pkg = await packageJsonOf(ports);
  const [packageManager, monorepo, typescript, sizes, repo] = await Promise.all([packageManagerOf(ports), monorepoOf(ports, pkg.workspaces), ports.exists('tsconfig.json'), sizesOf(ports), repoOf(ports)]);
  const major = frameworkMajor(pkg, framework);

  return {
    dims: { ...(major ? { framework_version: major } : {}), ...(packageManager ? { package_manager: packageManager } : {}), monorepo, typescript, ...sizes },
    repo
  };
}

const REPO_FIELDS: Record<Visibility, (repo: RepoIdentity, signedIn: boolean) => Record<string, string>> = {
  [Visibility.Public]: (repo) => ({ repo_name: repo.name }),
  [Visibility.Private]: (repo, signedIn) => ({ repo_hash: repo.hash, ...(signedIn ? { repo_name: repo.name } : {}) }),
  [Visibility.Unknown]: (repo) => ({ repo_hash: repo.hash })
};

export function projectFieldsOf({ dims, repo }: ProjectMeta, signedIn: boolean): Record<string, string | boolean> {
  if (!repo) {
    return { ...dims, repo_host: RepoHost.None };
  }

  return { ...dims, repo_host: repo.host, repo_visibility: repo.visibility, ...REPO_FIELDS[repo.visibility](repo, signedIn) };
}

export type VisibilityDeps = { fetch: typeof fetch; cache: VisibilityCache; today: () => string };

const VISIBILITY_OF_STATUS: Record<number, Visibility> = { [HTTP_OK]: Visibility.Public, [HTTP_NOT_FOUND]: Visibility.Private };

export const githubVisibility =
  ({ fetch: request, cache, today }: VisibilityDeps) =>
  async (name: string): Promise<Visibility> => {
    const key = sha256(`${REPO_SALT}${name.toLowerCase()}`);
    const [day, cached] = (cache.get(key) ?? '').split(':');
    if (day === today() && cached) {
      return cached as Visibility;
    }

    try {
      const response = await request(`${GITHUB_API}/${name}`, { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(VISIBILITY_TIMEOUT_MS) });
      const visibility = VISIBILITY_OF_STATUS[response.status] ?? Visibility.Unknown;
      if (visibility !== Visibility.Unknown) {
        cache.set(key, `${today()}:${visibility}`);
      }

      return visibility;
    } catch {
      return Visibility.Unknown;
    }
  };

export const fileVisibilityCache = (path: string = join(feegaHome(), VISIBILITY_FILE)): VisibilityCache => {
  const read = (): Record<string, string> => {
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return {};
    }
  };

  return {
    get: (key) => read()[key],
    set: (key, value) => {
      try {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify({ ...read(), [key]: value }));
      } catch {
        return;
      }
    }
  };
};
