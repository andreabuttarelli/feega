import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { breakpointsOf } from '../src/host/breakpoints.ts';
import { stylingOf } from '../src/host/styling.ts';
import { ToHost, ToView, type HostMessage } from '../src/messages.ts';
import { DARK } from './harness.mts';

const PORT = Number(process.env.PANEL_PORT ?? 6154);
const SETTLE_MS = 1000;
const dist = fileURLToPath(new URL('../dist/webview/', import.meta.url));
const APP = fileURLToPath(new URL('./fixtures/plugins-app', import.meta.url));
const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/panel.css"><style>${DARK}</style>
<script>window.acquireVsCodeApi = () => ({ postMessage: (m) => window.toHost(m) });</script>
</head><body class="vscode-dark"><div id="app"></div><script type="module" src="/panel.js"></script></body></html>`;

const server = createServer(async (req, res) => {
  const name = (req.url ?? '/').slice(1);
  if (!name) {
    res.writeHead(200, { 'content-type': 'text/html' }).end(html);
    return;
  }
  res.writeHead(200, { 'content-type': name.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(await readFile(join(dist, name)));
}).listen(PORT);

const browser = await chromium.launch();
const page = await browser.newPage();
const asked: string[] = [];
let project = 'first';
const styling = await stylingOf(APP);
const breakpoints = await breakpointsOf(APP);

const show = async (name: string) => {
  project = name;
  await page.evaluate((msg) => window.postMessage(msg, '*'), { kind: ToView.App, project: name, url: 'about:blank', styling, prefs: null, breakpoints, themes: [] });
  await page.waitForTimeout(SETTLE_MS);
};

const ready = new Promise<void>((done) => {
  void page.exposeFunction('toHost', (m: HostMessage) => {
    m.kind === ToHost.Ready && done();
    m.kind === ToHost.FlowsCacheShow && asked.push(project);
  });
});

await page.goto(`http://127.0.0.1:${PORT}/`);
await ready;

for (const name of ['first', 'first', 'second', 'first']) {
  await show(name);
}

await browser.close();
server.close();

assert.deepEqual(asked, ['first', 'second', 'first']);
console.log('ok   each project shown again gets its saved pictures back');
process.exit(0);
