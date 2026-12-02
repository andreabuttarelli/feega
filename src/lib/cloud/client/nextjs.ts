type Files = Record<string, Uint8Array>;
type Pkg = { dependencies?: Record<string, string>; devDependencies?: Record<string, string>; scripts?: Record<string, string> };
type Lock = { packages?: Record<string, { version?: string }> };

const PACKAGE = 'package.json';
const LOCKFILE = 'package-lock.json';
const LOCKED_NEXT = 'node_modules/next';
const DEV_SCRIPT = 'dev';
const WASM_SWC = '@next/swc-wasm-nodejs';
const TURBOPACK_FLAG = /\s+--turbo(pack)?\b/g;
const WEBPACK_FLAG = ' --webpack';
const NEXT_DEV = /\bnext\s+dev\b/;
const DEV_PARTS = /^dev:/;
const FIRST_TURBOPACK_DEFAULT_MAJOR = 16;
const MAJOR = /\d+/;
const CONFIGS = ['next.config.js', 'next.config.mjs', 'next.config.ts', 'next.config.mts', 'next.config.cjs'];
const DEFAULT_CONFIG = 'next.config.mjs';
const COMMONJS = /module\.exports|exports\.default/;
const USER_TAG = '.vm-user';
const NEXT_ENV = 'next-env.d.ts';
const FEEGA_LOADER = 'node_modules/.feega-inspect/next-loader.cjs';

export const LINK_WASM_SWC = `node -e "const fs = require('fs'); const wasm = 'node_modules/next/wasm/@next'; fs.rmSync(wasm, { recursive: true, force: true }); fs.mkdirSync(wasm, { recursive: true }); fs.symlinkSync(require('path').resolve('node_modules/${WASM_SWC}'), wasm + '/swc-wasm-nodejs')"`;

const SOURCE_MAPPED = `const withSource = (config) => ({
  ...config,
  webpack(webpackConfig, context) {
    const out = config.webpack ? config.webpack(webpackConfig, context) : webpackConfig;
    if (context.dev) {
      out.module.rules.push({ test: /\\.(jsx|tsx)$/, exclude: /node_modules/, enforce: 'pre', use: [{ loader: path.resolve('${FEEGA_LOADER}'), options: { root: context.dir } }] });
    }
    return out;
  }
});

const sourceMapped = async (phase, context) => withSource(typeof user === 'function' ? await user(phase, context) : user);
`;

const Module = { Esm: 'esm', CommonJs: 'commonjs' } as const;

const WRAPPERS: Record<(typeof Module)[keyof typeof Module], (userPath: string | null) => string> = {
  [Module.Esm]: (userPath: string | null) => `import path from 'node:path';
${userPath ? `import user from './${userPath}';` : 'const user = {};'}

${SOURCE_MAPPED}
export default sourceMapped;
`,
  [Module.CommonJs]: (userPath: string | null) => `const path = require('node:path');
const user = require('./${userPath}');

${SOURCE_MAPPED}
module.exports = sourceMapped;
`
};

const decoded = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes));
const encoded = (text: string) => new TextEncoder().encode(text);
const userPathOf = (config: string) => config.replace(/(\.[cm]?[jt]s)$/, `${USER_TAG}$1`);

function majorOf(range: string) {
  const major = range.match(MAJOR);

  return major ? Number(major[0]) : Infinity;
}

function bundled(script: string, major: number) {
  const bare = script.replace(TURBOPACK_FLAG, '');
  const bundler = major >= FIRST_TURBOPACK_DEFAULT_MAJOR && NEXT_DEV.test(bare) ? WEBPACK_FLAG : '';

  return `${bare}${bundler}`;
}

const webpackDev = (dev: string, major: number) => `${LINK_WASM_SWC} && ${bundled(dev, major)}`;

function devParts(scripts: Record<string, string>, major: number) {
  const parts = Object.entries(scripts).filter(([name, script]) => DEV_PARTS.test(name) && NEXT_DEV.test(script));

  return Object.fromEntries(parts.map(([name, script]) => [name, bundled(script, major)]));
}

const lockedNext = (lockfile: Uint8Array | undefined) => (lockfile ? (decoded(lockfile) as Lock).packages?.[LOCKED_NEXT]?.version : undefined);

function wrappedConfig(files: Files): Files {
  const config = CONFIGS.find((path) => files[path]);
  if (!config) {
    return { [DEFAULT_CONFIG]: encoded(WRAPPERS[Module.Esm](null)) };
  }

  const userPath = userPathOf(config);
  const kind = COMMONJS.test(new TextDecoder().decode(files[config])) ? Module.CommonJs : Module.Esm;

  return { [userPath]: files[config], [config]: encoded(WRAPPERS[kind](userPath)) };
}

export function nextInVm(files: Files) {
  if (!files[PACKAGE]) {
    return files;
  }

  const pkg: Pkg = decoded(files[PACKAGE]);
  const range = pkg.dependencies?.next ?? pkg.devDependencies?.next;
  const dev = pkg.scripts?.[DEV_SCRIPT];
  if (!range || !dev) {
    return files;
  }

  const version = lockedNext(files[LOCKFILE]) ?? range;
  const major = majorOf(version);
  const scripts = { ...pkg.scripts, ...devParts(pkg.scripts ?? {}, major), [DEV_SCRIPT]: webpackDev(dev, major) };
  const devDependencies = { ...pkg.devDependencies, [WASM_SWC]: version };

  return { ...files, ...wrappedConfig(files), [PACKAGE]: encoded(JSON.stringify({ ...pkg, scripts, devDependencies }, null, 2)) };
}

const withoutAdded = (files: Files, original: Files, paths: string[]) => Object.fromEntries(Object.entries(files).filter(([path]) => !paths.includes(path) || original[path]));

export function nextOutOfVm(files: Files, original: Files) {
  const config = CONFIGS.find((path) => files[userPathOf(path)]);
  const wrapped = config ? userPathOf(config) : DEFAULT_CONFIG;
  if (!files[wrapped] || original[wrapped]) {
    return files;
  }

  const kept = withoutAdded(files, original, [wrapped, NEXT_ENV]);

  return config ? { ...kept, [config]: files[wrapped], [PACKAGE]: original[PACKAGE] } : { ...kept, [PACKAGE]: original[PACKAGE] };
}
