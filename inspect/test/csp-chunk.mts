import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { panelHtml } from '../src/host/panel-html.ts';

const DIST = fileURLToPath(new URL('../dist/webview/', import.meta.url));
const NONCE = 'abc123nonce';
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const chunks = readdirSync(join(DIST, 'panel-chunks'));
const entry = chunks.find((name) => name.startsWith('panel-'))!;
const core = chunks.find((name) => name.startsWith('core-'))!;

const html = panelHtml({ script: `/panel-chunks/${entry}`, style: '/panel.css', cspSource: "'self'", nonce: NONCE }).replace('</body>', `<script type="module" nonce="${NONCE}">const engine = await import('/panel-chunks/${core}'); window.__engine = typeof engine.default.highlight;</script></body>`);
const policy = html.match(/Content-Security-Policy" content="([^"]+)"/)![1];

const server = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/') {
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': policy }).end(html);
    return;
  }
  let body: Buffer;
  try {
    body = readFileSync(join(DIST, path));
  } catch {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
});
await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
const { port } = server.address() as { port: number };

const browser = await chromium.launch();
const page = await browser.newPage();
const violations: string[] = [];
page.on('console', (m) => m.text().includes('Content Security Policy') && violations.push(m.text()));
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForFunction(() => (window as unknown as { __engine?: string }).__engine !== undefined, null, { timeout: 10_000 });
console.log('policy:', policy);
console.log('engine:', await page.evaluate(() => (window as unknown as { __engine: string }).__engine));
console.log('violations:', JSON.stringify(violations.filter((v) => v.includes('panel-chunks'))));
assert.equal(await page.evaluate(() => (window as unknown as { __engine: string }).__engine), 'function');
assert.equal(violations.filter((v) => v.includes('panel-chunks')).length, 0);
await browser.close();
server.close();
process.exit(0);
