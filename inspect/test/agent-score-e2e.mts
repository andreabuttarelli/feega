import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { chromium } from '@playwright/test';
import { localTools } from '../../npx/src/mcp/local-tools.ts';
import { mcpServer } from '../../npx/src/mcp/server.ts';
import type { CloudDeps } from '../../npx/src/mcp/tools.ts';
import { memoryAccountStore } from '../src/host/account.ts';
import { memoryOnboardingStore } from '../src/host/onboarding.ts';
import { Onboarding } from '../src/messages.ts';
import { editorRegistry } from '../src/host/local-bridge/editors.ts';
import { publishLocalTo } from '../src/host/local-bridge/publish.ts';
import type { Platform } from '../src/host/platform.ts';
import { inspectSession } from '../src/host/session.ts';
import type { HostMessage, ViewMessage } from '../src/messages.ts';
import { SettingKey } from '../src/settings.ts';

process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const LAUNCHER = fileURLToPath(new URL('../dist/launcher/', import.meta.url));
const DIST = fileURLToPath(new URL('../dist/webview/', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents', 'feega-media', 'agent-score');
const PANEL_PORT = Number(process.env.PANEL_PORT ?? 5998);
const DARK = ':root{--vscode-editor-background:#1f1f1f;--vscode-foreground:#cccccc;--vscode-sideBar-background:#181818;--vscode-focusBorder:#0078d4;--vscode-font-family:-apple-system,system-ui,sans-serif}';
const AGENT = 'Claude Code';
const SETTLE_MS = 1500;

const root = mkdtempSync(join(tmpdir(), 'agent-score-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, 'svelte.config.js'), 'export default { kit: {} };\n');
mkdirSync(SHOTS, { recursive: true });
mkdirSync(join(root, 'src/routes'), { recursive: true });
writeFileSync(
  join(root, 'src/routes/+page.svelte'),
  `<header><b>Northwind</b></header>
<section class="hero"><h1>Plan your launch in an afternoon</h1><p class="lead">Briefs, timelines and assets for your whole team, in one calm place that nobody has to configure.</p><a class="cta" href="/">Start free</a></section>
<svelte:head><style>
  body { margin: 0; font-family: Inter, system-ui, sans-serif; background: #ffffff; }
  header { padding: 20px 48px; background: #14213d; color: #ffffff; }
  .hero { padding: 72px 48px 40px; }
  .hero h1 { font-size: 56px; line-height: 1.9; margin: 0 0 16px; color: #14213d; }
  .lead { font-size: 20px; color: #c9cdd6; max-width: 640px; line-height: 1.2; }
  .cta { display: inline-block; background: #ff6a1a; color: #ffffff; padding: 14px 28px; border-radius: 12px; text-decoration: none; font-size: 18px; }
</style></svelte:head>
`
);

const pageHtml = `<!doctype html><html><head><meta charset="utf-8"><style>body{padding:0 20px}</style><link rel="stylesheet" href="/panel.css"><style>${DARK}</style>
<script>window.acquireVsCodeApi = () => ({ postMessage: (m) => window.toHost(m) });</script>
</head><body class="vscode-dark"><div id="app"></div><script type="module" src="/panel.js"></script></body></html>`;

const server = createServer(async (req, res) => {
  const name = (req.url ?? '/').slice(1).replace(/\?.*$/, '');
  if (!name) {
    res.writeHead(200, { 'content-type': 'text/html' }).end(pageHtml);
    return;
  }
  res.writeHead(200, { 'content-type': name.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(await readFile(join(DIST, name)));
}).listen(PANEL_PORT);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
if (process.env.PROBE) {
  page.on('console', (m) => console.log('console', m.text().slice(0, 400)));
  page.on('pageerror', (e) => console.log('pageerror', e.stack?.slice(0, 600)));
}

let handle: (message: HostMessage) => unknown = () => undefined;
const sent: ViewMessage[] = [];
const registry = editorRegistry({ dir: mkdtempSync(join(tmpdir(), 'agent-score-reg-')), alive: () => true });
const platform = {
  account: memoryAccountStore(),
  onboarding: { ...memoryOnboardingStore(), read: async () => Onboarding.Seen },
  version: '1',
  launcher: LAUNCHER,
  send: (message: ViewMessage) => (sent.push(message), void page.evaluate((m) => window.postMessage(m, '*'), message as never).catch(() => undefined)),
  receive: (h: typeof handle) => void (handle = h),
  settings: () => ({ [SettingKey.DevCommand]: '' }),
  stored: () => undefined,
  store: async () => undefined,
  log: (line: string) => process.env.PROBE && console.log('log', line),
  notify: () => undefined,
  warn: async () => false,
  localBridge: publishLocalTo(registry)
} as unknown as Platform;

await page.exposeFunction('toHost', (m: HostMessage) => handle(m));
const session = inspectSession(platform, root);
await page.goto(`http://127.0.0.1:${PANEL_PORT}/`);
await session.start();
await page.locator('.overlay').waitFor({ timeout: 240_000 });
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '01-before-score.png') });

const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
const client = new Client({ name: 'scripted-agent', version: '0' });
await Promise.all([mcpServer({ cwd: root } as CloudDeps, '0', localTools({ registry, send: fetch, cwd: root, git: async () => '', cloud: 'http://localhost:4700' })).connect(serverSide), client.connect(clientSide)]);

const result = (await client.callTool({ name: 'feega_check', arguments: { action: 'score', agent: AGENT } })) as { isError?: boolean; content: { type: string; text?: string }[] };
const text = result.content[0].text ?? '';
writeFileSync(join(SHOTS, 'feega_score-result.json'), text);
console.log(result.isError ? 'ERROR' : 'OK', text.slice(0, 1800));

await page.waitForTimeout(SETTLE_MS * 2);
await page.screenshot({ path: join(SHOTS, '02-after-score-pins.png') });
await page.locator('[data-testid=checks-button]').click();
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '03-checks-menu-score.png') });

console.log('pins', await page.locator('[data-testid*=pin]').count());
await client.close();
await browser.close();
server.close();
await session.stop();
process.exit(0);
