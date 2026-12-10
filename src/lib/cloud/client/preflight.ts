export enum Level {
  Note = 'note',
  Warning = 'warning'
}

export type Finding = { level: Level; message: string };

type Files = Record<string, Uint8Array>;
type Pkg = { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; workspaces?: unknown; engines?: { node?: string }; scripts?: Record<string, string> };

export const VM_NODE_MAJOR = 24;

const NPM_LOCKFILE = 'package-lock.json';
const PACKAGE = 'package.json';
const NVMRC = '.nvmrc';
const PNPM_WORKSPACE = 'pnpm-workspace.yaml';
const UNSUPPORTED_PROTOCOLS = ['workspace:', 'catalog:'];
const LIFECYCLE_SCRIPTS = ['preinstall', 'install', 'postinstall', 'prepare'];

const OTHER_LOCKFILES: Record<string, string> = {
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'Yarn',
  'bun.lock': 'Bun',
  'bun.lockb': 'Bun'
};

const UNUSABLE_DEPENDENCIES: Record<string, { level: Level; reason: string }> = {
  pg: { level: Level.Warning, reason: 'opens a TCP connection to a database, and a browser tab cannot' },
  mysql2: { level: Level.Warning, reason: 'opens a TCP connection to a database, and a browser tab cannot' },
  mongodb: { level: Level.Warning, reason: 'opens a TCP connection to a database, and a browser tab cannot' },
  mongoose: { level: Level.Warning, reason: 'opens a TCP connection to a database, and a browser tab cannot' },
  ioredis: { level: Level.Warning, reason: 'opens a TCP connection to a server, and a browser tab cannot' },
  redis: { level: Level.Warning, reason: 'opens a TCP connection to a server, and a browser tab cannot' },
  prisma: { level: Level.Warning, reason: 'needs a native query engine and a database' },
  '@prisma/client': { level: Level.Warning, reason: 'needs a native query engine and a database' },
  'better-sqlite3': { level: Level.Warning, reason: 'is a native module' },
  sqlite3: { level: Level.Warning, reason: 'is a native module' },
  canvas: { level: Level.Warning, reason: 'is a native module' },
  'node-sass': { level: Level.Warning, reason: 'is a native module, use sass instead' },
  puppeteer: { level: Level.Warning, reason: 'drives a browser Cloud cannot download' },
  playwright: { level: Level.Warning, reason: 'drives a browser Cloud cannot download' },
  sharp: { level: Level.Note, reason: 'is a native image library, image processing may fail' }
};

const SCRIPT_TOOLS = [
  { tool: 'bun', signal: /\bbunx?\b/, level: Level.Warning, reason: 'Cloud has no Bun' },
  { tool: 'pnpm', signal: /\bpnpm\b/, level: Level.Note, reason: 'pnpm may not be available in Cloud' },
  { tool: 'yarn', signal: /\byarn\b/, level: Level.Note, reason: 'Yarn may not be available in Cloud' }
];

const SKIPPED_GENERATORS = [/prisma generate/, /patch-package/, /panda codegen/, /graphql-codegen/, /openapi-typescript/, /paraglide-js compile/];

export const WASM_BINDINGS = [{ pkg: 'rolldown', binding: '@rolldown/binding-wasm32-wasi', dir: (version: string) => `/tmp/rolldown-${version}` }];

export const wasmSeedsOf = (installed: Record<string, string | undefined>) =>
  WASM_BINDINGS.flatMap(({ pkg, binding, dir }) => {
    const version = installed[pkg];

    return version ? [{ dir: dir(version), spec: `${binding}@${version}` }] : [];
  });

const decoded = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

function packageOf(files: Files): Pkg | null {
  try {
    return files[PACKAGE] ? JSON.parse(decoded(files[PACKAGE])) : null;
  } catch {
    return null;
  }
}

const minMajorOf = (range: string) => {
  const majors = range
    .split('||')
    .map((part) => part.trim())
    .filter((part) => !part.startsWith('<'))
    .map((part) => Number(/(\d+)/.exec(part)?.[1]))
    .filter((major) => !Number.isNaN(major));

  return majors.length ? Math.min(...majors) : null;
};

const note = (message: string): Finding => ({ level: Level.Note, message });

function lockfileFindings(files: Files): Finding[] {
  if (files[NPM_LOCKFILE]) {
    return [];
  }

  return Object.entries(OTHER_LOCKFILES)
    .filter(([file]) => files[file])
    .map(([file, manager]) => note(`this repo is locked by ${manager} (${file}). Cloud installs with npm and ignores it, so versions may differ.`));
}

function workspaceFindings(files: Files, pkg: Pkg): Finding[] {
  const dependencies = { ...pkg.dependencies, ...pkg.devDependencies };
  const linked = Object.entries(dependencies).filter(([, range]) => UNSUPPORTED_PROTOCOLS.some((protocol) => range.startsWith(protocol)));
  const monorepo = pkg.workspaces || files[PNPM_WORKSPACE] ? [note('this repo uses workspaces. Cloud installs the root only.')] : [];
  const unsupported = linked.map(([name, range]) => ({ level: Level.Warning, message: `${name} uses ${range}, which npm cannot install.` }));

  return [...monorepo, ...unsupported];
}

function engineFindings(files: Files, pkg: Pkg): Finding[] {
  const wanted = [pkg.engines?.node, files[NVMRC] && decoded(files[NVMRC]).trim().replace(/^v/, '')].filter((range): range is string => Boolean(range));
  const tooNew = wanted.map((range) => ({ range, major: minMajorOf(range) })).filter(({ major }) => major !== null && major > VM_NODE_MAJOR);

  return tooNew.map(({ range }) => ({ level: Level.Warning, message: `this repo asks for Node ${range}, and the VM runs Node ${VM_NODE_MAJOR}.` }));
}

function dependencyFindings(pkg: Pkg): Finding[] {
  const names = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });

  return names.filter((name) => name in UNUSABLE_DEPENDENCIES).map((name) => ({ level: UNUSABLE_DEPENDENCIES[name].level, message: `${name} ${UNUSABLE_DEPENDENCIES[name].reason}.` }));
}

function scriptFindings(pkg: Pkg): Finding[] {
  const scripts = Object.entries(pkg.scripts ?? {});
  const tools = SCRIPT_TOOLS.filter(({ signal }) => scripts.some(([, command]) => signal.test(command))).map(({ tool, level, reason }) => ({ level, message: `a script calls ${tool}. ${reason}.` }));
  const skipped = scripts
    .filter(([name]) => LIFECYCLE_SCRIPTS.includes(name))
    .flatMap(([name, command]) => SKIPPED_GENERATORS.filter((signal) => signal.test(command)).map(() => note(`${name} runs "${command}", and Cloud installs without lifecycle scripts, so generated code may be missing.`)));

  return [...tools, ...skipped];
}

export function preflightOf(files: Files): Finding[] {
  const pkg = packageOf(files);
  if (!pkg) {
    return [];
  }

  return [...lockfileFindings(files), ...workspaceFindings(files, pkg), ...engineFindings(files, pkg), ...dependencyFindings(pkg), ...scriptFindings(pkg)];
}
