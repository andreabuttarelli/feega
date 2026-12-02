export type Pkg = { name?: string; version?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string>; exports?: Record<string, unknown> };

const SYNC_STEPS = [
  { pkg: '@sveltejs/kit', bin: 'svelte-kit', args: ['sync'] },
  { pkg: 'nuxt', bin: 'nuxi', args: ['prepare'] }
];

export const peerConflictIn = (output: string) => output.includes('ERESOLVE');

export const CJS_BROKEN = ['vite'];
export const PATCHES_VERSION = 3;
export const KIT_SYNC_UTILS = '@sveltejs/kit/src/core/sync/utils.js';
const AWAITED_VERSION = "const { VERSION } = await import_peer('svelte/compiler');";
const IMPORTED_VERSION = "import { VERSION } from 'svelte/compiler';";
const ROOT = '.';

const dependenciesOf = (pkg: Pkg) => ({ ...pkg.dependencies, ...pkg.devDependencies });

export const syncStepsOf = (pkg: Pkg) => SYNC_STEPS.filter((step) => step.pkg in dependenciesOf(pkg));

type SyncStep = (typeof SYNC_STEPS)[number];

export const syncFailureOf = ({ bin, args }: SyncStep, code: number) => (code === 0 ? null : new Error(`${bin} ${args.join(' ')} exited with ${code}, see the log`));

export function esmEntryOf(pkg: Pkg): Pkg | null {
  const root = pkg.exports?.[ROOT] as Record<string, unknown> | undefined;
  if (!pkg.name || !CJS_BROKEN.includes(pkg.name) || typeof root !== 'object' || root === null || !root.import || !root.require) {
    return null;
  }

  const { require: _, ...esm } = root;

  return { ...pkg, exports: { ...pkg.exports, [ROOT]: esm } };
}

export const withoutAwaitedVersion = (source: string) => (source.includes(AWAITED_VERSION) ? source.replace(AWAITED_VERSION, IMPORTED_VERSION) : null);

export const INLANG_IMPORT_PLUGINS = '@inlang/sdk/dist/plugin/importPlugins.js';
const DATA_URL_PLUGIN = 'moduleAsURL = "data:text/javascript;base64," + btoa(moduleAsText);';
const FILE_PLUGIN = 'moduleAsURL = "/tmp/inlang-plugin-" + Date.now() + Math.random().toString(36).slice(2) + ".mjs"; (await import("node:fs")).writeFileSync(moduleAsURL, moduleAsText);';

export const withPluginsFromFile = (source: string) => (source.includes(DATA_URL_PLUGIN) ? source.replace(DATA_URL_PLUGIN, FILE_PLUGIN) : null);
