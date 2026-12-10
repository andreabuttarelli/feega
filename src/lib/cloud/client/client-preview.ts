type Pkg = { scripts?: { build?: string }; dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
type Files = Record<string, string>;
type Asset = string | Uint8Array;

export const PREVIEW_BUILD_ENV = 'FEEGA_PREVIEW_BUILD';
export const PREVIEW_OUT_DIR = '.feega-preview';
const ADAPTER_DIR = '/tmp/feega-preview';
const ADAPTER_ENTRY = `file://${ADAPTER_DIR}/node_modules/@sveltejs/adapter-static/index.js`;

type Env = Record<string, string>;
type Static = { outDir: string; env: Env; install: string[][]; notices: string[] };
type Refused = { error: string };

export type BuildPlan = (Static & { error?: undefined; command: string[] }) | (Refused & { command?: undefined; outDir?: undefined; env?: undefined; install?: undefined; notices?: undefined });

type Framework = { name: string; is: (pkg: Pkg) => boolean; recipe: (pkg: Pkg, files: Files) => Static | Refused };

const BUILD = ['npm', 'run', 'build'];
const NEXT_CONFIG = /^next\.config\.(js|mjs|cjs|ts)$/;
const STATIC_EXPORT = /output\s*:\s*['"]export['"]/;
const MAP_COMMENT = /\n?\/[/*]# sourceMappingURL=[^\n]*$/;
const DROPPED = [/\.map$/, /(^|\/)\.env(\.|$)/];
const ADAPTER_STATIC = '@sveltejs/adapter-static';
const ADAPTER_BY_KIT_MAJOR: Record<number, string> = { 1: '^2.0.0', 2: '^3.0.0' };
const LATEST_KIT_MAJOR = 2;
const SERVER_LOAD = /(^|\/)src\/routes\/(.*\/)?\+(page|layout)\.server\.(js|ts)$/;
const API_ROUTE = /(^|\/)src\/routes\/(.*\/)?\+server\.(js|ts)$/;
const FORM_ACTIONS = /export\s+const\s+actions\b/;

const has = (pkg: Pkg, name: string) => Boolean(pkg.dependencies?.[name] ?? pkg.devDependencies?.[name]);

const nextExports = (files: Files) => Object.entries(files).some(([path, text]) => NEXT_CONFIG.test(path) && STATIC_EXPORT.test(text));

const kitMajorOf = (pkg: Pkg) => {
  const declared = Number(/\d+/.exec(pkg.dependencies?.['@sveltejs/kit'] ?? pkg.devDependencies?.['@sveltejs/kit'] ?? '')?.[0]);

  return ADAPTER_BY_KIT_MAJOR[declared] ? declared : LATEST_KIT_MAJOR;
};

const paths = (files: Files, rule: RegExp) => Object.keys(files).filter((path) => rule.test(path));

const SERVER_FEATURES: { label: string; found: (files: Files) => boolean }[] = [
  { label: 'server load functions', found: (files) => paths(files, SERVER_LOAD).length > 0 },
  { label: 'form actions', found: (files) => paths(files, SERVER_LOAD).some((path) => FORM_ACTIONS.test(files[path])) },
  { label: 'API routes', found: (files) => paths(files, API_ROUTE).length > 0 }
];

function kitNotices(files: Files): string[] {
  const missing = SERVER_FEATURES.filter((feature) => feature.found(files)).map((feature) => feature.label);

  return missing.length ? [`This app uses ${missing.join(', ')}. A client preview is static, so they will not run there.`] : [];
}

const kitInstall = (pkg: Pkg) => [['install', '--prefix', ADAPTER_DIR, '--legacy-peer-deps', '--no-audit', '--no-fund', '--ignore-scripts', `${ADAPTER_STATIC}@${ADAPTER_BY_KIT_MAJOR[kitMajorOf(pkg)]}`]];

const plain = (outDir: string): Static => ({ outDir, env: {}, install: [], notices: [] });

const FRAMEWORKS: Framework[] = [
  { name: 'Next', is: (pkg) => has(pkg, 'next'), recipe: (_pkg, files) => (nextExports(files) ? plain('out') : { error: "Next apps need output: 'export' in next.config for a client preview" }) },
  { name: 'SvelteKit', is: (pkg) => has(pkg, '@sveltejs/kit'), recipe: (pkg, files) => ({ outDir: PREVIEW_OUT_DIR, env: { [PREVIEW_BUILD_ENV]: ADAPTER_ENTRY }, install: kitInstall(pkg), notices: kitNotices(files) }) },
  { name: 'Vite', is: (pkg) => has(pkg, 'vite'), recipe: () => plain('dist') }
];

const UNSUPPORTED = { error: `client previews support Vite, SvelteKit and Next (output: 'export') apps` };

export function buildPlanOf(pkg: Pkg, files: Files): BuildPlan {
  if (!pkg.scripts?.build) {
    return { error: 'package.json has no build script' };
  }

  const framework = FRAMEWORKS.find((f) => f.is(pkg));
  if (!framework) {
    return UNSUPPORTED;
  }

  const recipe = framework.recipe(pkg, files);
  return 'error' in recipe ? recipe : { ...recipe, command: BUILD };
}

const kept = (path: string) => !DROPPED.some((rule) => rule.test(path));

const stripped = (path: string, text: Asset): Asset => (/\.(js|mjs|css)$/.test(path) && typeof text === 'string' ? text.replace(MAP_COMMENT, '\n') : text);

export const uploadOf = (files: Record<string, Asset>): Record<string, Asset> => Object.fromEntries(Object.entries(files).filter(([path]) => kept(path)).map(([path, text]) => [path, stripped(path, text)]));
