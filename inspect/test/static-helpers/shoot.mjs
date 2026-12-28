import { build } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.OUT;
await build({ configFile: false, root: here, base: './', plugins: [svelte({ configFile: false })], build: { outDir: join(out, 'site'), emptyOutDir: true, rollupOptions: { input: { index: join(here, 'index.html'), states: join(here, 'states.html') } } }, logLevel: 'error' });
const server = createServer((req, res) => {
  const file = join(out, 'site', req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  try {
    const type = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html';
    const body = readFileSync(file);
    res.writeHead(200, { 'content-type': type });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch();
for (const width of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, `helpers-${width}.png`) });
  page.on('pageerror', (error) => console.log('pageerror', error.stack.split('\n').slice(0,4).join(' | ')));
  await page.goto(`http://127.0.0.1:${port}/states.html`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, `states-${width}.png`) });
}
await browser.close();
server.close();
