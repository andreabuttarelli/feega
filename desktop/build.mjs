import { execFileSync } from 'node:child_process';
import { access, cp, mkdir, readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const CLI = here('../npx/dist/cli.cjs');

const exists = (path) => access(path).then(() => true, () => false);

if (process.env.FEEGA_REUSE_CLI !== '1' || !(await exists(CLI))) {
  const { version: packaged } = JSON.parse(await readFile(here('package.json'), 'utf8'));
  const version = process.env.FEEGA_BUILD_VERSION || packaged;
  execFileSync(process.execPath, [here('../npx/build.mjs'), `--version=${version}`], { stdio: 'inherit' });
}

const LIBRARY_DIRS = [here('../packages/library/items'), here('../packages/library/pro')];
const PAGES_DIR = here('../packages/library/pages');

const manifestsOf = async (dir) => {
  const entries = await readdir(dir, { withFileTypes: true });
  return Promise.all(entries.filter((entry) => entry.isDirectory()).map(async (entry) => JSON.parse(await readFile(`${dir}/${entry.name}/manifest.json`, 'utf8'))));
};

const libraryItems = {
  name: 'library-items',
  setup(plugin) {
    plugin.onResolve({ filter: /^feega:library-items$/ }, (args) => ({ path: args.path, namespace: 'library-items' }));
    plugin.onLoad({ filter: /.*/, namespace: 'library-items' }, async () => ({ contents: JSON.stringify({ items: (await Promise.all(LIBRARY_DIRS.map(manifestsOf))).flat(), pages: await manifestsOf(PAGES_DIR) }), loader: 'json' }));
  }
};

const node = { bundle: true, platform: 'node', format: 'cjs', target: 'node20', external: ['electron', 'electron-updater', '@babel/preset-*'], define: { __FEEGA_VERSION__: JSON.stringify('desktop') } };

await build({ ...node, entryPoints: [here('src/main/main.ts')], outfile: here('dist/main.cjs') });
await build({ ...node, entryPoints: [here('src/main/preload.ts')], outfile: here('dist/preload.cjs') });
await build({ ...node, entryPoints: [here('src/main/view-preload.ts')], outfile: here('dist/view-preload.cjs') });
await build({ ...node, entryPoints: [here('src/main/wake-preload.ts')], outfile: here('dist/wake-preload.cjs') });
await build({ bundle: true, platform: 'browser', format: 'iife', target: 'chrome130', entryPoints: [here('src/renderer/renderer.ts')], outfile: here('dist/renderer/renderer.js'), plugins: [libraryItems] });

await mkdir(here('dist/renderer'), { recursive: true });
const STATIC = ['index.html', 'wake-settings.html', 'style.css', 'launch.css', 'fonts.css', 'pixel-band.png', 'fonts'];

for (const name of STATIC) {
  await cp(here(`src/renderer/${name}`), here(`dist/renderer/${name}`), { recursive: true });
}
await cp(here('../inspect/src/webview/tab-bar.css'), here('dist/renderer/tab-bar.css'));
await cp(here('../packages/home-ui/new-project.css'), here('dist/renderer/new-project.css'));
await cp(here('../packages/desktop-ui/tokens.css'), here('dist/renderer/tokens.css'));
