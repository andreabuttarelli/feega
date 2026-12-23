import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const CLI = fileURLToPath(new URL('../../npx/dist/cli.cjs', import.meta.url));
const FAKE_PORT = 5491;
const STYLE = 'src/routes/theme.css';
const SECONDS = 1000;
mkdirSync(SHOTS, { recursive: true });

const project = mkdtempSync(join(tmpdir(), 'origin-app-'));
cpSync(SOURCE, project, { recursive: true });
symlinkSync(MODULES, join(project, 'node_modules'));
writeFileSync(join(project, '.gitignore'), 'node_modules\n');
mkdirSync(join(project, 'src/routes'), { recursive: true });
writeFileSync(join(project, STYLE), ':root {\n  --brand: #111111;\n}\n');
writeFileSync(join(project, 'src/routes/+layout.svelte'), `<script>\n  import './theme.css';\n  let { children } = $props();\n</script>\n\n{@render children()}\n`);

const home = mkdtempSync(join(tmpdir(), 'origin-home-'));
mkdirSync(join(home, '.config/feega'), { recursive: true });
writeFileSync(join(home, '.config/feega/session.json'), JSON.stringify({ access_token: 'fake', refresh_token: 'fake', expires_at: Math.floor(Date.now() / SECONDS) + 86400, user: { id: 'u1', email: 'ada@example.com' } }));

const asked: string[] = [];
const fake = createServer((req, res) => {
  asked.push(`${req.method} ${req.url}`);
  const reply = (body: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  const routes: Record<string, unknown> = {
    'GET /api/v1/orgs': { orgs: [] },
    'GET /api/v1/figma': { team: 'Acme', connected: true, connectedBy: 'ada@example.com', canManage: true },
    'POST /api/v1/figma/tokens': { outcome: 'ok', tokens: [{ name: '--brand', kind: 'color', value: '#ff5100' }, { name: '--accent', kind: 'color', value: '#1a56ff' }] }
  };
  reply(routes[`${req.method} ${req.url}`] ?? {});
}).listen(FAKE_PORT);

const env = { ...process.env, FEEGA_HOME: home, FEEGA_WEB_URL: `http://127.0.0.1:${FAKE_PORT}`, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
const host = spawn(process.execPath, [CLI, project, '--no-open', '--port', '5493'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
host.stdout.on('data', (chunk) => (out += chunk));
host.stderr.on('data', (chunk) => (out += chunk));
const url = await new Promise<string>((resolve, reject) => {
  const timer = setInterval(() => {
    const found = out.match(/http:\/\/(?:127\.0\.0\.1|localhost):5493\S*/);
    found && (clearInterval(timer), resolve(found[0]));
  }, 300);
  setTimeout(() => reject(new Error(`no editor url\n${out}`)), 90 * SECONDS);
});

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto(url);
await page.locator('[data-testid=welcome]').waitFor({ timeout: 90 * SECONDS });
await page.waitForTimeout(3 * SECONDS);
await page.locator('[data-testid=welcome-goal-boards]').click();
await page.locator('[data-testid=welcome-next]').click();
await page.locator('[data-testid=welcome-origin-question]').waitFor();
await page.screenshot({ path: join(SHOTS, '1-question.png') });

await page.locator('[data-testid=welcome-origin-figma]').click();
await page.locator('[data-testid=figma-file]').fill('https://www.figma.com/design/abc123/Brand');
await page.locator('[data-testid=figma-read]').click();
await page.locator('[data-testid=figma-row]').first().waitFor();
await page.waitForTimeout(SECONDS);
await page.screenshot({ path: join(SHOTS, '2-import-opened.png') });

await page.locator('[data-testid=figma-apply]').click();
await page.locator('[data-testid=figma-applied]').waitFor();
await page.locator('[data-testid=figma-done]').click();
await page.locator('[data-testid=welcome-arrived]').waitFor();
assert.equal((await page.locator('[data-testid=welcome-arrived]').textContent())?.trim(), '2 colours came in from Figma.');
assert.equal(await page.locator('[data-testid^=welcome-origin-figma]').count(), 0);
await page.screenshot({ path: join(SHOTS, '3-arrived.png') });

const written = readFileSync(join(project, STYLE), 'utf8');
assert.match(written, /--brand: #ff5100/);
assert.match(written, /--accent: #1a56ff/);
console.log('file:', written.replace(/\n/g, ' '));
console.log('server saw:', asked.filter((line) => line.includes('figma')).join(', '));

await page.locator('[data-testid=welcome-build]').click();
await page.locator('[data-stage=consent]').waitFor();
await page.screenshot({ path: join(SHOTS, '4-first-answer-goes-on.png') });

await browser.close();
host.kill();
fake.close();
console.log('ok');
process.exit(0);
