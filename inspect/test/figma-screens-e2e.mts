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
import { assertLiveHeading } from './live-frames';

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
writeFileSync(join(project, '.feega/settings.json'), JSON.stringify({}));
const home = mkdtempSync(join(tmpdir(), 'figma-screens-home-'));
mkdirSync(join(home, '.config/feega'), { recursive: true });
writeFileSync(join(home, '.config/feega/session.json'), JSON.stringify({ access_token: 'fake', refresh_token: 'fake', expires_at: Math.floor(Date.now() / SECONDS) + 86400, user: { id: 'u1', email: 'ada@example.com' } }));

const HERO = Buffer.from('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', 'base64');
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
  await page.locator('[data-testid=import-source-figma]').click();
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
assert.equal(await screen('Home').locator('[data-testid=figma-screen-why]').textContent(), 'Your own page owns /');
assert.equal(await page.locator('[data-testid=figma-title]').textContent(), 'we found 4 screens and 12 components');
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
await assertLiveHeading(page, '/home', 'Design in your codebase', { fontFamily: 'Inter' });

await page.locator('[data-testid=editor-modes] [data-mode=boards]').click();
await page.waitForTimeout(4 * SECONDS);
await shot('k6-boards.png');

assert.ok(exists('.feega/boards/sign-in/board.json'));

await page.locator('[data-testid=editor-modes] [data-mode=design]').click();
await page.waitForTimeout(3 * SECONDS);
await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
await page.waitForTimeout(6 * SECONDS);
await shot('k7b-undo-after-board.png');
for (const path of created) {
  assert.ok(!exists(path), `${path} gone after one undo`);
}
assert.equal(readFileSync(aboutFile, 'utf8'), aboutBefore);

await browser.close();
host.kill();
fake.close();
console.log('ok');
process.exit(0);
