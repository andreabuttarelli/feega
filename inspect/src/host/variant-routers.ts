import { readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import type { FileChange } from '@feega/live-edit/files';
import { Kind, bestOf, segmentsOf, type Segment } from '../route-match';
import { pageOfFile } from './page-route';
import { listedFiles } from './project-routes';
import { listFiles } from './project-scan';
import { readRouterConfig, type ConfigEntry } from './router-config';

export enum RouterKind {
  SvelteKit = 'SvelteKit',
  Astro = 'Astro',
  NextApp = 'Next.js app router',
  NextPages = 'Next.js pages router',
  Nuxt = 'Nuxt',
  Gatsby = 'Gatsby',
  Remix = 'Remix file routes',
  Config = 'a router config'
}

export type Refused = { ok: false; reason: string };

export type Project = { root: string; deps: Set<string>; files: string[]; read: (file: string) => Promise<string | null> };

export type Register = (pattern: string, target: string, current: (file: string) => string | null) => Promise<FileChange | Refused>;

export type Found = {
  kind: RouterKind;
  source: string;
  pattern: string;
  siblings: string[];
  wrappers: string[];
  exists: (pattern: string) => boolean;
  target: (pattern: string) => string | Refused;
  register: Register | null;
};

type Spellings = Partial<Record<Exclude<Kind, Kind.Static>, (name: string) => string>>;

const BRACKETS: Spellings = {
  [Kind.Param]: (name) => `[${name}]`,
  [Kind.CatchAll]: (name) => `[...${name}]`,
  [Kind.Optional]: (name) => `[[${name}]]`,
  [Kind.OptionalCatchAll]: (name) => `[[...${name}]]`
};

const SPELLINGS: Record<RouterKind, Spellings> = {
  [RouterKind.SvelteKit]: BRACKETS,
  [RouterKind.Astro]: { [Kind.Param]: BRACKETS[Kind.Param], [Kind.CatchAll]: BRACKETS[Kind.CatchAll] },
  [RouterKind.NextApp]: BRACKETS,
  [RouterKind.NextPages]: { [Kind.Param]: BRACKETS[Kind.Param], [Kind.CatchAll]: BRACKETS[Kind.CatchAll], [Kind.OptionalCatchAll]: BRACKETS[Kind.OptionalCatchAll] },
  [RouterKind.Nuxt]: { [Kind.Param]: BRACKETS[Kind.Param], [Kind.CatchAll]: BRACKETS[Kind.CatchAll], [Kind.Optional]: BRACKETS[Kind.Optional] },
  [RouterKind.Gatsby]: { [Kind.Param]: BRACKETS[Kind.Param], [Kind.CatchAll]: BRACKETS[Kind.CatchAll] },
  [RouterKind.Remix]: { [Kind.Param]: (name) => `$${name}`, [Kind.CatchAll]: () => '$', [Kind.Optional]: (name) => `($${name})` },
  [RouterKind.Config]: { [Kind.Param]: (name) => `:${name}`, [Kind.CatchAll]: () => '*', [Kind.Optional]: (name) => `:${name}?` }
};

const SPLAT = 'splat';

const refusal = (reason: string): Refused => ({ ok: false, reason });

export const isRefused = (value: unknown): value is Refused => typeof value === 'object' && value !== null && (value as Refused).ok === false;

export function spelled(kind: RouterKind, pattern: string): string[] | Refused {
  const parts: string[] = [];
  for (const segment of segmentsOf(pattern)) {
    const spell = segment.kind === Kind.Static ? () => segment.name : SPELLINGS[kind][segment.kind];
    if (!spell) {
      return refusal(`${kind} has no ${segment.kind} routes, so ${pattern} cannot be written there`);
    }
    parts.push(spell(segment.name));
  }

  return parts;
}

export const paramSegments = (pattern: string): Segment[] => segmentsOf(pattern).filter((segment) => segment.kind !== Kind.Static);

const GROUP = /^\(.*\)$/;
const PAGE_EXTENSION = /\.([^./]+)$/;
const WRAPPER_EXTENSIONS = ['tsx', 'jsx', 'ts', 'js'];
const WRAPPER_NAMES = ['layout', 'template', 'loading', 'error', 'not-found'];
const FLAT_SEPARATOR = '.';
const FLAT_INDEX = '_index';

type FileRouter = {
  base: RegExp;
  isPage: (file: string) => boolean;
  route: (file: string) => string | null;
  siblings: string[];
  wrappers: string[];
  place: (at: { base: string; groups: string[]; parts: string[]; ext: string }) => string;
};

const routeOfPage = (file: string): string | null => pageOfFile(file)?.route ?? null;

const flatRoute = (file: string): string | null => {
  const name = file.slice('app/routes/'.length).replace(PAGE_EXTENSION, '');
  if (name.includes('/')) {
    return null;
  }
  const out: string[] = [];
  const pieces = name.split(FLAT_SEPARATOR);
  for (const [index, piece] of pieces.entries()) {
    if (piece === FLAT_INDEX && index === pieces.length - 1) {
      continue;
    }
    if (piece.startsWith('_') && !piece.startsWith(FLAT_INDEX)) {
      continue;
    }
    if (piece === '$') {
      out.push(`[...${SPLAT}]`);
      continue;
    }
    if (/^\(\$[\w]+\)$/.test(piece)) {
      out.push(`[[${piece.slice(2, -1)}]]`);
      continue;
    }
    if (piece.startsWith('$')) {
      out.push(`[${piece.slice(1)}]`);
      continue;
    }
    if (/[()[\]]/.test(piece) || piece.startsWith('_')) {
      return null;
    }
    out.push(piece.replace(/_$/, ''));
  }

  return `/${out.join('/')}`;
};

const underBase = (file: string, test: RegExp) => test.test(file);

const FILE_ROUTERS: Partial<Record<RouterKind, FileRouter>> = {
  [RouterKind.SvelteKit]: {
    base: /^((?:src\/)?routes)\//,
    isPage: (file) => file.endsWith('/+page.svelte') && underBase(file, /^(?:src\/)?routes\//),
    route: routeOfPage,
    siblings: ['+page.ts', '+page.js', '+page.server.ts', '+page.server.js'],
    wrappers: [],
    place: ({ base, groups, parts }) => posix.join(base, ...groups, ...parts, '+page.svelte')
  },
  [RouterKind.Astro]: {
    base: /^(src\/pages)\//,
    isPage: (file) => file.endsWith('.astro') && underBase(file, /^src\/pages\//),
    route: routeOfPage,
    siblings: [],
    wrappers: [],
    place: ({ base, parts }) => `${posix.join(base, ...parts)}.astro`
  },
  [RouterKind.NextApp]: {
    base: /^((?:src\/)?app)\//,
    isPage: (file) => /(^|\/)page\.[jt]sx?$/.test(file) && underBase(file, /^(?:src\/)?app\//),
    route: routeOfPage,
    siblings: [],
    wrappers: WRAPPER_NAMES.flatMap((name) => WRAPPER_EXTENSIONS.map((ext) => `${name}.${ext}`)),
    place: ({ base, groups, parts, ext }) => posix.join(base, ...groups, ...parts, `page.${ext}`)
  },
  [RouterKind.NextPages]: {
    base: /^((?:src\/)?pages)\//,
    isPage: (file) => /\.[jt]sx?$/.test(file) && underBase(file, /^(?:src\/)?pages\//),
    route: routeOfPage,
    siblings: [],
    wrappers: [],
    place: ({ base, parts, ext }) => `${posix.join(base, ...parts)}.${ext}`
  },
  [RouterKind.Nuxt]: {
    base: /^((?:app\/)?pages)\//,
    isPage: (file) => file.endsWith('.vue') && underBase(file, /^(?:app\/)?pages\//),
    route: routeOfPage,
    siblings: [],
    wrappers: [],
    place: ({ base, parts }) => `${posix.join(base, ...parts)}.vue`
  },
  [RouterKind.Gatsby]: {
    base: /^(src\/pages)\//,
    isPage: (file) => /\.[jt]sx?$/.test(file) && underBase(file, /^src\/pages\//),
    route: routeOfPage,
    siblings: [],
    wrappers: [],
    place: ({ base, parts, ext }) => `${posix.join(base, ...parts)}.${ext}`
  },
  [RouterKind.Remix]: {
    base: /^(app\/routes)\//,
    isPage: (file) => /\.[jt]sx?$/.test(file) && underBase(file, /^app\/routes\//),
    route: flatRoute,
    siblings: [],
    wrappers: [],
    place: ({ base, parts, ext }) => `${base}/${parts.join(FLAT_SEPARATOR)}.${ext}`
  }
};

const GROUPS_OF = (file: string, base: string): string[] => {
  const folders = posix.dirname(posix.relative(base, file)).split('/').filter((part) => part && part !== '.');
  const leading: string[] = [];
  for (const folder of folders) {
    if (!GROUP.test(folder)) {
      break;
    }
    leading.push(folder);
  }

  return leading;
};

const extensionOf = (file: string): string => PAGE_EXTENSION.exec(file)?.[1] ?? 'tsx';

function fileFound(kind: RouterKind, router: FileRouter, project: Project, path: string): Found | null {
  const pages = project.files.filter(router.isPage).map((file) => ({ file, route: router.route(file) }));
  const routes = pages.flatMap((page) => (page.route ? [page.route] : []));
  const pattern = bestOf(routes, path);
  const page = pattern ? pages.find((candidate) => candidate.route === pattern) : null;
  if (!pattern || !page) {
    return null;
  }

  const base = router.base.exec(page.file)![1];
  const folder = posix.dirname(page.file);
  const listed = new Set(project.files);
  const near = (names: string[]) => names.map((name) => posix.join(folder, name)).filter((file) => listed.has(file));
  const target = (wanted: string): string | Refused => {
    const parts = spelled(kind, wanted);

    return isRefused(parts) ? parts : router.place({ base, groups: GROUPS_OF(page.file, base), parts, ext: extensionOf(page.file) });
  };

  return {
    kind,
    source: page.file,
    pattern,
    siblings: near(router.siblings),
    wrappers: folder === base ? [] : near(router.wrappers),
    exists: (wanted) => project.files.some((file) => router.route(file) === wanted || routeOfPage(file) === wanted),
    target,
    register: null
  };
}

const CONFIG_MARKER = /createBrowserRouter|createHashRouter|createMemoryRouter|createRoutesFromElements|<Routes|<Route\b|createRouter|routes\s*[:=]|@react-router\/dev\/routes/;
const CONFIG_FILE = /\.(tsx?|jsx?|mjs)$/;
const CONFIG_MAX_FILES = 2000;
const CONFIG_MAX_BYTES = 256_000;
const SPEC_EXTENSIONS = ['', '.tsx', '.ts', '.jsx', '.js', '.vue', '.svelte', '/index.tsx', '/index.ts', '/index.jsx', '/index.js', '/index.vue'];
const ALIASES = ['@/', '~/'];
const SOURCE_DIR = 'src';
const SPEC_EXTENSION = /\.(tsx?|jsx?|vue|svelte|mjs|cjs)$/;
const WORD = /[^A-Za-z0-9]+/;

const canonicalOf = (abs: string): string =>
  `/${abs
    .split('/')
    .filter(Boolean)
    .map((part) => {
      if (part === '*') {
        return `[...${SPLAT}]`;
      }
      const optional = /^:([\w$]+)\?$/.exec(part);
      const param = /^:([\w$]+)$/.exec(part);

      return optional ? `[[${optional[1]}]]` : param ? `[${param[1]}]` : part;
    })
    .join('/')}`;

async function resolved(project: Project, config: string, entry: ConfigEntry): Promise<string | null> {
  const ref = entry.ref!;
  const alias = ALIASES.find((prefix) => ref.spec.startsWith(prefix));
  const relative = ref.spec.startsWith('.') || ref.fromDir;
  const base = alias ? posix.join(SOURCE_DIR, ref.spec.slice(alias.length)) : relative ? posix.join(posix.dirname(config), ref.spec) : null;
  if (base === null) {
    return null;
  }
  for (const suffix of SPEC_EXTENSIONS) {
    if ((await project.read(`${base}${suffix}`)) !== null && SPEC_EXTENSION.test(`${base}${suffix}`)) {
      return `${base}${suffix}`;
    }
  }

  return null;
}

function specFor(entry: ConfigEntry, config: string, to: string): string {
  const ref = entry.ref!;
  const keepsExtension = SPEC_EXTENSION.test(ref.spec);
  const stripped = keepsExtension ? to : to.replace(SPEC_EXTENSION, '');
  const alias = ALIASES.find((prefix) => ref.spec.startsWith(prefix));
  if (alias && to.startsWith(`${SOURCE_DIR}/`)) {
    return `${alias}${stripped.slice(SOURCE_DIR.length + 1)}`;
  }
  const relative = posix.relative(posix.dirname(config), stripped);

  return ref.fromDir || relative.startsWith('.') ? relative : `./${relative}`;
}

const kebab = (text: string) => text.toLowerCase().replace(WORD, '-').replace(/^-+|-+$/g, '');

const pascal = (text: string) =>
  text
    .split(WORD)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');

function copyName(source: string, pattern: string): string {
  const words = segmentsOf(pattern)
    .filter((segment) => segment.kind === Kind.Static)
    .map((segment) => segment.name)
    .join('-');
  const extension = posix.extname(source);
  const first = posix.basename(source, extension).charAt(0);
  const name = first === first.toUpperCase() && first !== first.toLowerCase() ? pascal(words) : kebab(words);

  return posix.join(posix.dirname(source), `${name || 'page'}${extension}`);
}

function ownPath(entry: ConfigEntry, parts: string[]): string | Refused {
  const absolute = `/${parts.join('/')}`;
  if (entry.own?.startsWith('/') || entry.parent === '') {
    return entry.own?.startsWith('/') ? absolute : parts.join('/');
  }
  const parent = entry.parent === '/' ? '' : entry.parent;
  if (!absolute.startsWith(`${parent}/`)) {
    return refusal(`${absolute} has to sit under ${parent} like the page it copies, because the router config nests it there`);
  }

  return absolute.slice(parent.length + 1);
}

const BROKEN = (file: string): Refused => refusal(`${file} does not parse, so Feega will not edit it: fix it, or add the route there by hand`);

async function configFound(project: Project, path: string): Promise<Found | Refused | null> {
  const listed = await listFiles(project.root, CONFIG_FILE, CONFIG_MAX_FILES);
  const files = listed.map((file) => posix.relative(project.root, file.split('\\').join('/'))).filter((file) => !file.endsWith('.d.ts') && !file.includes('.feega/'));
  const configs: { file: string; text: string; entries: ConfigEntry[]; add: NonNullable<ReturnType<typeof readRouterConfig>>['add'] }[] = [];
  let broken: string | null = null;

  for (const file of files) {
    const text = await project.read(file);
    if (text === null || text.length > CONFIG_MAX_BYTES || !CONFIG_MARKER.test(text)) {
      continue;
    }
    const read = readRouterConfig(text);
    if (!read) {
      broken ??= file;
      continue;
    }
    configs.push({ file, text, ...read });
  }

  const candidates = configs.flatMap((config) => config.entries.filter((entry) => entry.ref).map((entry) => ({ config, entry, route: canonicalOf(entry.abs) })));
  const pattern = bestOf(candidates.map((candidate) => candidate.route), path);
  if (!pattern) {
    return broken ? BROKEN(broken) : null;
  }

  const match = candidates.filter((candidate) => candidate.route === pattern).at(-1)!;
  const source = await resolved(project, match.config.file, match.entry);
  if (!source) {
    return null;
  }

  const taken = new Set(configs.flatMap((config) => config.entries.map((entry) => canonicalOf(entry.abs))));
  const register: Register = async (wanted, target, current) => {
    const parts = spelled(RouterKind.Config, wanted);
    if (isRefused(parts)) {
      return parts;
    }
    const own = ownPath(match.entry, parts);
    if (isRefused(own)) {
      return own;
    }
    const text = current(match.config.file) ?? match.config.text;
    const fresh = readRouterConfig(text);
    const entry = fresh?.entries.find((candidate) => candidate.at === match.entry.at || candidate.abs === match.entry.abs);
    const after = fresh && entry ? fresh.add(entry, { own, spec: specFor(match.entry, match.config.file, target) }) : null;

    return after === null ? refusal(`could not add the route to ${match.config.file} safely: add it there by hand`) : { path: match.config.file, before: match.config.text, after };
  };

  return { kind: RouterKind.Config, source, pattern, siblings: [], wrappers: [], exists: (wanted) => taken.has(wanted), target: (wanted) => copyName(source, wanted), register };
}

const DEPENDENCY_ROUTERS: [string[], RouterKind[]][] = [
  [['astro'], [RouterKind.Astro]],
  [['nuxt'], [RouterKind.Nuxt]],
  [['next'], [RouterKind.NextApp, RouterKind.NextPages]],
  [['@sveltejs/kit'], [RouterKind.SvelteKit]],
  [['gatsby'], [RouterKind.Gatsby]],
  [['@react-router/dev', '@remix-run/dev', '@remix-run/react'], [RouterKind.Config, RouterKind.Remix]],
  [['react-router', 'react-router-dom', 'vue-router'], [RouterKind.Config]]
];

export const routersOf = (deps: Set<string>): RouterKind[] => DEPENDENCY_ROUTERS.find(([names]) => names.some((name) => deps.has(name)))?.[1] ?? [];

export async function projectOf(root: string): Promise<Project> {
  const manifest = await readFile(`${root}/package.json`, 'utf8').catch(() => '{}');
  let deps = new Set<string>();
  try {
    const parsed = JSON.parse(manifest);
    deps = new Set(Object.keys({ ...parsed.dependencies, ...parsed.devDependencies }));
  } catch {
    deps = new Set();
  }

  return { root, deps, files: await listedFiles(root), read: (file) => readFile(`${root}/${file}`, 'utf8').catch(() => null) };
}

export async function findPage(project: Project, path: string): Promise<Found | Refused | null> {
  for (const kind of routersOf(project.deps)) {
    const router = FILE_ROUTERS[kind];
    const found = router ? fileFound(kind, router, project, path) : await configFound(project, path);
    if (found) {
      return found;
    }
  }

  return null;
}
