import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { studioScreens } from '../../packages/figma-components/src/fixtures-screens';
import { studioTokens } from '../../packages/figma-components/src/fixtures-studio';
import { composioFigma } from '../../src/lib/server/figma/composio-figma';
import { fakeComposio } from '../../src/lib/server/figma/fake-composio';
import { importComponents } from '../../src/lib/server/figma/figma-components';
import { fileKeyOf } from '../../src/lib/server/figma/figma-tokens';

const SHOTS = process.env.SHOTS_DIR!;
const WIDTH = Number(process.env.SHOT_W ?? 1440);
const HEIGHT = Number(process.env.SHOT_H ?? 900);
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const CLI = fileURLToPath(new URL('../../npx/dist/cli.cjs', import.meta.url));
const FAKE_PORT = 5591;
const EDITOR_PORT = 5593;
const SECONDS = 1000;
const FILE_KEY = 'Screens555';
const measure = (text: string, style: { fontSize?: number; lineHeightPx?: number }) => ({ w: text.length * (style.fontSize ?? 14) * 0.55, h: style.lineHeightPx ?? 20 });
mkdirSync(SHOTS, { recursive: true });

const composio = fakeComposio({ files: { [FILE_KEY]: studioScreens(measure) }, images: { heroimg01: `http://127.0.0.1:${FAKE_PORT}/img/hero.png` } });
const port = composioFigma({ apiKey: 'fake', fetcher: composio.fetcher });

const project = mkdtempSync(join(tmpdir(), 'figma-screens-app-'));
cpSync(SOURCE, project, { recursive: true });
symlinkSync(MODULES, join(project, 'node_modules'));
writeFileSync(join(project, '.gitignore'), 'node_modules\n');
mkdirSync(join(project, '.feega'), { recursive: true });
writeFileSync(join(project, '.feega/settings.json'), JSON.stringify({ 'feegaInspect.figmaComponents': true, 'feegaInspect.penpot': false }));
const home = mkdtempSync(join(tmpdir(), 'figma-screens-home-'));
mkdirSync(join(home, '.config/feega'), { recursive: true });
writeFileSync(join(home, '.config/feega/session.json'), JSON.stringify({ access_token: 'fake', refresh_token: 'fake', expires_at: Math.floor(Date.now() / SECONDS) + 86400, user: { id: 'u1', email: 'ada@example.com' } }));

const HERO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const fake = createServer(async (req, res) => {
  const send = (status: number, body: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  if (req.url === '/img/hero.png') {
    res.writeHead(200, { 'content-type': 'image/png' }).end(HERO);
    return;
  }
  const chunks: Buffer[] = [];
  for await (const part of req) {
    chunks.push(part as Buffer);
  }
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  const route = `${req.method} ${req.url}`;
  if (route === 'GET /api/v1/orgs') {
    return send(200, { orgs: [] });
  }
  if (route === 'GET /api/v1/figma') {
    return send(200, { team: 'Acme', connected: true, connectedBy: 'ada@example.com', canManage: true });
  }
  if (route === 'POST /api/v1/figma/tokens') {
    return send(200, { outcome: 'ok', tokens: studioTokens });
  }
  if (route === 'POST /api/v1/figma/components') {
    return send(200, await importComponents(port, 'org-1', fileKeyOf(String(body.file))!));
  }
  send(200, {});
}).listen(FAKE_PORT);

const env = { ...process.env, FEEGA_HOME: home, FEEGA_WEB_URL: `http://127.0.0.1:${FAKE_PORT}`, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
const host = spawn(process.execPath, [CLI, project, '--no-open', '--port', String(EDITOR_PORT)], { env, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => host.kill());
let out = '';
host.stdout.on('data', (chunk) => (out += chunk));
host.stderr.on('data', (chunk) => (out += chunk));
const url = await new Promise<string>((resolve, reject) => {
  const timer = setInterval(() => {
    const found = out.match(new RegExp(`http://(?:127\\.0\\.0\\.1|localhost):${EDITOR_PORT}\\S*`));
    found && (clearInterval(timer), resolve(found[0]));
  }, 300);
  setTimeout(() => reject(new Error(`no editor url\n${out}`)), 90 * SECONDS);
});

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
page.setDefaultTimeout(40 * SECONDS);
await page.goto(url);
await page.waitForTimeout(6 * SECONDS);

const shot = (name: string) => page.screenshot({ path: join(SHOTS, name) });
const exists = (path: string) => existsSync(join(project, path));
const created = ['src/routes/home/+page.svelte', 'src/routes/plans/+page.svelte', 'src/lib/components/figma/Button.svelte', 'src/lib/components/figma/Card.svelte', '.feega/boards/sign-in/board.json', 'static/figma/heroimg01.png'];
const aboutFile = join(project, 'src/routes/about/+page.svelte');
const aboutBefore = readFileSync(aboutFile, 'utf8');
const screen = (name: string) => page.locator('[data-testid=figma-screen]').filter({ has: page.locator('.name', { hasText: new RegExp(`^${name}$`) }) });
const route = (name: string) => screen(name).locator('[data-testid=figma-screen-route]');

async function readFile_() {
  await page.locator('[data-testid=design-system-mode]').click();
  await page.locator('[data-testid=figma-open]').click();
  await page.locator('[data-testid=figma-file]').fill(`https://www.figma.com/design/${FILE_KEY}/Fixture`);
  await page.locator('[data-testid=figma-read]').click();
  await page.locator('[data-testid=figma-screen]').first().waitFor({ timeout: 60 * SECONDS });
  await page.waitForTimeout(2 * SECONDS);
}

async function choose(shots: boolean) {
  await route('Pricing').fill('/about');
  await route('Pricing').dispatchEvent('change');
  await screen('Pricing').locator('[data-testid=figma-screen-clash]').waitFor();
  await page.waitForTimeout(SECONDS);
  shots && (await shot('k2-clash.png'));
  await route('Pricing').fill('/plans');
  await route('Pricing').dispatchEvent('change');
  await screen('Sign in').locator('[role=radio]', { hasText: 'Board' }).click();
  await screen('Landing \\(messy\\)').locator('[role=radio]', { hasText: 'Skip' }).click();
  await page.waitForTimeout(2 * SECONDS);
  await page.locator('[data-testid=figma-title]').scrollIntoViewIfNeeded();
  shots && (await shot('k3-choices.png'));
}

async function apply(name: string) {
  await page.locator('[data-testid=figma-apply]').click();
  await page.locator('[data-testid=figma-open-page]').waitFor({ timeout: 60 * SECONDS });
  await page.waitForTimeout(SECONDS);
  await shot(name);
  for (const path of created) {
    assert.ok(exists(path), `${path} written`);
  }
  assert.equal(readFileSync(aboutFile, 'utf8'), aboutBefore);
}

await readFile_();
await shot('k1-screens.png');
assert.equal(await page.locator('[data-testid=figma-screen]').first().getAttribute('data-mode'), 'page');
assert.equal(await screen('Home').locator('[data-testid=figma-screen-shot]').count(), 2);
await choose(true);
await apply('k4-done.png');
assert.match(readFileSync(join(project, 'src/routes/home/+page.svelte'), 'utf8'), /@media \(max-width: 599px\)/);

await page.locator('[data-testid=figma-undo]').click();
await page.waitForTimeout(6 * SECONDS);
for (const path of created) {
  assert.ok(!exists(path), `${path} gone after one undo`);
}
assert.equal(readFileSync(aboutFile, 'utf8'), aboutBefore);
await shot('k7-after-undo.png');

await readFile_();
await choose(false);
await apply('k4b-done-again.png');
await page.locator('[data-testid=figma-open-page]').click();
await page.waitForTimeout(12 * SECONDS);
await shot('k5-page-on-canvas.png');

await page.locator('[data-testid=editor-modes] [data-mode=boards]').click();
await page.waitForTimeout(4 * SECONDS);
await shot('k6-boards.png');

assert.ok(exists('.feega/boards/sign-in/board.json'));

await browser.close();
host.kill();
fake.close();
console.log('ok');
process.exit(0);
