import { build } from 'esbuild';
import { cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const OUT = here('static/app-panel');

await rm(OUT, { recursive: true, force: true });
await cp(here('inspect/dist/webview'), OUT, { recursive: true });
await build({ entryPoints: [here('inspect/src/webview/web-shell/entry.ts')], outfile: `${OUT}/shell.js`, bundle: true, minify: true, platform: 'browser', format: 'esm', target: 'es2022' });
