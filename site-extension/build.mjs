import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const DIST = here('dist/');

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await build({
  entryPoints: { background: here('src/background.ts'), content: here('src/content.ts'), popup: here('src/popup.ts') },
  outdir: DIST,
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  logLevel: 'warning'
});
await build({
  entryPoints: { 'local-target': here('local-target/local-target.ts') },
  outdir: here('dist-tools/'),
  outExtension: { '.js': '.mjs' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  alias: { $lib: here('../src/lib') },
  logLevel: 'warning'
});
await cp(here('manifest.json'), `${DIST}manifest.json`);
await cp(here('popup.html'), `${DIST}popup.html`);
