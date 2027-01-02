import { writeFileSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const require = createRequire(join(ROOT, 'package.json'));
const { build } = require('vite');
const { svelte } = await import(join(ROOT, 'node_modules/@sveltejs/vite-plugin-svelte/src/index.js'));
const { effectIsolation } = await import(join(ROOT, 'inspect/effect-isolation.mjs'));
const { boardRender } = await import(join(ROOT, 'packages/board-render/vite-plugin.mjs'));
const out = join(ROOT, 'mobile/assets/panel');

await build({ configFile: false, logLevel: 'error', root: join(ROOT, 'inspect/src/webview'), plugins: [effectIsolation(), boardRender(), svelte({ configFile: false })], build: { outDir: out, emptyOutDir: true, assetsInlineLimit: 100_000_000, cssCodeSplit: false, modulePreload: false, rollupOptions: { input: join(ROOT, 'inspect/src/webview/main.ts'), output: { format: 'iife', entryFileNames: 'app.js', assetFileNames: 'app.[ext]', inlineDynamicImports: true } } } });

const js = readFileSync(join(out, 'app.js'), 'utf8');
const css = readFileSync(join(out, 'app.css'), 'utf8');
const html = `<!doctype html><html lang="en" data-layout="chat"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>${css.replaceAll('</style', '<\\/style')}</style></head><body class="vscode-dark"><div id="app"></div><script>${js.replaceAll('</script', '<\\/script')}</script></body></html>`;
writeFileSync(join(out, 'panel.html'), html);
rmSync(join(out, 'app.js'));
rmSync(join(out, 'app.css'));
console.log(`panel for the app: ${html.length} bytes`);
