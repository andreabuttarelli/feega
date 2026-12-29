import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as esbuild, context } from 'esbuild';
import { build as vite } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { effectIsolation } from './effect-isolation.mjs';
import { batchStyles } from './launcher/batch-styles.mjs';
import { boardRender } from '../packages/board-render/vite-plugin.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const SOURCE_MAP = here('../packages/source-map/src/');
const LAUNCHER = here('dist/launcher/');
const PLAYWRIGHT_SHOT = `${LAUNCHER}playwright/`;
const PLAYWRIGHT_CORE = dirname(createRequire(import.meta.url).resolve('playwright-core/package.json'));

const BRIDGE_FILES = JSON.parse(await readFile(here('src/host/bridge-files.json'), 'utf8'));

const batchedStyles = {
  name: 'batched-styles',
  setup(plugin) {
    plugin.onLoad({ filter: /modern-screenshot\/dist\/index\.mjs$/ }, async ({ path }) => ({ contents: batchStyles(await readFile(path, 'utf8')), loader: 'js' }));
  }
};
const BUNDLED_BRIDGE_FILES = ['bridge.js', 'capture-lib.js'];

const WATCH = process.argv.includes('--watch');

await rm(here('dist'), { recursive: true, force: true });

await import('./check-names.mjs');

const HOST = {
  entryPoints: [here('src/host/extension.ts')],
  outfile: here('dist/extension.cjs'),
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode', '@babel/preset-*']
};

if (WATCH) {
  await (await context(HOST)).watch();
} else {
  await esbuild(HOST);
}

await esbuild({ entryPoints: [here('../packages/site-grade/src/inpage.ts')], outfile: here('dist/grade-page.js'), bundle: true, platform: 'browser', format: 'iife', target: 'es2020', minify: true });

const CATALOG_BUILDER =here('dist/catalog-builder.mjs');
await esbuild({ entryPoints: [here('../packages/library/src/catalog.ts')], outfile: CATALOG_BUILDER, bundle: true, platform: 'node', format: 'esm', target: 'node20' });
await writeFile(here('dist/library.json'), JSON.stringify((await import(pathToFileURL(CATALOG_BUILDER).href)).buildCatalog(here('../packages/library/items'), here('../packages/library/tokens.css'))));
await rm(CATALOG_BUILDER);

const CHANGELOG_DIR = here('../src/lib/content/changelog/');
const CHANGELOG_SHIPPED = 3;
const CHANGELOG_BUILDER = here('dist/changelog-builder.mjs');
const changelogFiles = (await readdir(CHANGELOG_DIR)).filter((f) => /^2.*\.ts$/.test(f) && !f.endsWith('.test.ts')).sort().reverse().slice(0, CHANGELOG_SHIPPED);
await esbuild({ stdin: { contents: `${changelogFiles.map((f, i) => `import e${i} from './${f}';`).join('\n')}\nexport default [${changelogFiles.map((_, i) => `e${i}`).join(',')}];`, resolveDir: CHANGELOG_DIR, loader: 'ts' }, outfile: CHANGELOG_BUILDER, bundle: true, platform: 'node', format: 'esm' });
await writeFile(here('dist/changelog.json'), JSON.stringify((await import(pathToFileURL(CHANGELOG_BUILDER).href)).default));
await rm(CHANGELOG_BUILDER);

await esbuild({
  entryPoints: [`${SOURCE_MAP}vite.ts`],
  outfile: `${LAUNCHER}vite.js`,
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: ['vite', 'svelte', 'svelte/*', '@vue/compiler-sfc', '@astrojs/compiler/sync', './bridge.js', '@babel/preset-*'],
  banner: { js: "import { createRequire as bundledRequire } from 'node:module'; const require = bundledRequire(import.meta.url);" }
});
await Promise.all(BRIDGE_FILES.filter((f) => !BUNDLED_BRIDGE_FILES.includes(f)).map((f) => cp(`${SOURCE_MAP}${f}`, `${LAUNCHER}${f}`)));
await esbuild({ entryPoints: [`${SOURCE_MAP}bridge.js`], outfile: `${LAUNCHER}bridge.js`, bundle: true, platform: 'browser', format: 'esm', target: 'es2020', minify: true, external: ['./capture-lib.js'] });
await esbuild({ entryPoints: [here('launcher/capture-lib.entry.js')], outfile: `${LAUNCHER}capture-lib.js`, bundle: true, platform: 'browser', format: 'esm', target: 'es2020', minify: true, plugins: [batchedStyles] });
await cp(here('launcher/launch.mjs'), `${LAUNCHER}launch.mjs`);
await esbuild({ entryPoints: [here('../packages/carry-on/src/worker-main.ts')], outfile: `${LAUNCHER}carry-worker.mjs`, bundle: true, minify: true, platform: 'node', format: 'esm', target: 'node20' });
await cp(here('launcher/die-with-parent.mjs'), `${LAUNCHER}die-with-parent.mjs`);
await cp(here('launcher/own-plugin.mjs'), `${LAUNCHER}own-plugin.mjs`);
await cp(here('launcher/renderer-config.mjs'), `${LAUNCHER}renderer-config.mjs`);
await cp(here('launcher/next-preload.cjs'), `${LAUNCHER}next-preload.cjs`);
await cp(here('launcher/astro.mjs'), `${LAUNCHER}astro.mjs`);
await cp(here('launcher/nuxt-layer'), `${LAUNCHER}nuxt-layer`, { recursive: true });
await esbuild({ entryPoints: [here('src/host/playwright-launcher.ts')], outfile: `${PLAYWRIGHT_SHOT}lib/shot.cjs`, bundle: true, minify: true, platform: 'node', format: 'cjs', target: 'node20', external: ['bufferutil', 'utf-8-validate'] });
await Promise.all(['package.json', 'browsers.json'].map((file) => cp(join(PLAYWRIGHT_CORE, file), `${PLAYWRIGHT_SHOT}${file}`)));
await esbuild({ entryPoints: [here('../npx/src/mcp/local-run.ts')], outfile: `${LAUNCHER}mcp.cjs`, bundle: true, minify: true, platform: 'node', format: 'cjs', target: 'node20' });
await esbuild({ entryPoints: [here('src/host/agent-runs/detached/supervisor-main.ts')], outfile: `${LAUNCHER}run-supervisor.cjs`, bundle: true, minify: true, platform: 'node', format: 'cjs', target: 'node20' });
await esbuild({
  entryPoints: [`${SOURCE_MAP}next-loader.ts`],
  outfile: `${LAUNCHER}next-loader.cjs`,
  bundle: true,
  minify: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['svelte', 'svelte/*', '@vue/compiler-sfc', '@astrojs/compiler/sync', '@babel/preset-*'],
  define: { 'import.meta.url': 'importMetaUrl' },
  banner: { js: "const importMetaUrl = require('node:url').pathToFileURL(__filename).href;" },
  footer: { js: 'module.exports = module.exports.default;' }
});
await esbuild({ entryPoints: [`${SOURCE_MAP}expo-babel.ts`], outfile: `${LAUNCHER}expo-babel.cjs`, bundle: true, minify: true, platform: 'node', format: 'cjs', target: 'node20', footer: { js: 'module.exports = module.exports.default;' } });
await esbuild({ entryPoints: [`${SOURCE_MAP}expo-preload-entry.ts`], outfile: `${LAUNCHER}expo-preload.cjs`, bundle: true, minify: true, platform: 'node', format: 'cjs', target: 'node20' });

const LIBRARY_ITEM = /packages\/library\/(items|pages)\/.*\?raw$/;

const entryCssOf = (bundle, chunk, seenChunks = new Set(), seenCss = new Set()) => {
  if (seenChunks.has(chunk.fileName)) {
    return [];
  }
  seenChunks.add(chunk.fileName);

  const files = [];
  for (const imported of chunk.imports) {
    const next = bundle[imported];
    if (next?.type === 'chunk') {
      files.push(...entryCssOf(bundle, next, seenChunks, seenCss));
    }
  }
  for (const css of chunk.viteMetadata?.importedCss ?? []) {
    if (!seenCss.has(css)) {
      seenCss.add(css);
      files.push(css);
    }
  }

  return files;
};

const fixedEntry = {
  name: 'fixed-entry',
  enforce: 'post',
  generateBundle(_options, bundle) {
    const entry = Object.values(bundle).find((chunk) => chunk.type === 'chunk' && chunk.isEntry);
    this.emitFile({ type: 'asset', fileName: 'panel.js', source: `import './${entry.fileName}';\n` });
    const css = entryCssOf(bundle, entry).map((file) => `@import './${file}';\n`).join('');
    this.emitFile({ type: 'asset', fileName: 'panel.css', source: css });
  }
};

await vite({
  configFile: false,
  base: './',
  root: here('src/webview'),
  plugins: [effectIsolation(), boardRender(), svelte({ configFile: false }), fixedEntry],
  build: {
    watch: WATCH ? {} : null,
    outDir: here('dist/webview'),
    emptyOutDir: true,
    cssCodeSplit: true,
    modulePreload: false,
    rollupOptions: {
      input: here('src/webview/main.ts'),
      output: {
        format: 'es',
        entryFileNames: 'panel-chunks/panel-[hash].js',
        chunkFileNames: 'panel-chunks/[name]-[hash].js',
        assetFileNames: 'panel-chunks/[name]-[hash].[ext]',
        hashCharacters: 'hex',
        manualChunks: (id) => (LIBRARY_ITEM.test(id) ? 'library-items' : undefined)
      }
    }
  }
});

const HOME_DIR = here('dist/webview/home/');
const HOME_ASSETS = [
  ['../packages/desktop-ui/tokens.css', 'tokens.css'],
  ['../desktop/src/renderer/fonts.css', 'fonts.css'],
  ['../desktop/src/renderer/fonts', 'fonts'],
  ['../desktop/src/renderer/style.css', 'style.css'],
  ['src/webview/tab-bar.css', 'tab-bar.css'],
  ['../packages/home-ui/web.css', 'web.css']
];
for (const entry of ['web', 'vscode']) {
  await esbuild({ entryPoints: [here(`../packages/home-ui/src/${entry}.ts`)], outfile: `${HOME_DIR}${entry === 'web' ? 'home' : entry}.js`, bundle: true, minify: true, platform: 'browser', format: 'iife', target: 'chrome111' });
}
for (const [from, to] of HOME_ASSETS) {
  await cp(here(from), `${HOME_DIR}${to}`, { recursive: true });
}
