import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { assertLiveHeading } from './live-frames';

const SHOTS = process.env.SHOTS_DIR!;
const WIDTH = Number(process.env.SHOT_W ?? 1440);
const HEIGHT = Number(process.env.SHOT_H ?? 900);
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const CLI = fileURLToPath(new URL('../../npx/dist/cli.cjs', import.meta.url));
const RECORDED = JSON.parse(readFileSync(fileURLToPath(new URL('../src/host/penpot-paste/penpot-checkbox.fixture.json', import.meta.url)), 'utf8'));
const FAKE_PORT = 5591;
const EDITOR_PORT = 5593;
const SECONDS = 1000;
const FILE_ID = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'fake-penpot-token';
const ROOT_FRAME = '00000000-0000-0000-0000-000000000000';
mkdirSync(SHOTS, { recursive: true });

const fill = (fillColor: string) => [{ fillColor, fillOpacity: 1 }];
const leaf = (text: string, fontSize: string, fontWeight: string, colour: string) => ({ text, fontFamily: 'Inter', fontSize, fontWeight, fontStyle: 'normal', lineHeight: '1.2', letterSpacing: '0', fills: fill(colour) });
const content = (...leaves: object[]) => ({ type: 'root', children: [{ type: 'paragraph-set', children: [{ type: 'paragraph', textAlign: 'left', children: leaves }] }] });

function screen(id: string, name: string, width: number, height: number, heading: string, size: string) {
  return {
    [id]: { id, type: 'frame', name, parentId: ROOT_FRAME, x: 0, y: 0, width, height, fills: fill('#0f172a'), layout: 'flex', layoutFlexDir: 'column', layoutGap: { rowGap: 16, columnGap: 16 }, layoutPadding: { p1: 48, p2: 48, p3: 48, p4: 48 }, shapes: [`${id}-title`, `${id}-body`] },
    [`${id}-title`]: { id: `${id}-title`, type: 'text', name: 'Title', parentId: id, x: 48, y: 48, width: width - 96, height: 60, growType: 'auto-height', content: content(leaf(heading, size, '700', '#ffffff')) },
    [`${id}-body`]: { id: `${id}-body`, type: 'text', name: 'Body', parentId: id, x: 48, y: 140, width: width - 96, height: 40, growType: 'auto-height', content: content(leaf('Drawn in Penpot, written as code.', '18', '400', '#cbd5e1')) }
  };
}

const [recordedPage] = Object.values(RECORDED.data.pagesIndex) as { objects: Record<string, { id: string }> }[];
const checkboxId = Object.keys(recordedPage!.objects).find((id) => id !== ROOT_FRAME && recordedPage!.objects[id]!.parentId === ROOT_FRAME) ?? Object.keys(recordedPage!.objects)[1]!;
const objects = { ...recordedPage!.objects, ...screen('home-desktop', 'Home desktop', 1280, 800, 'Design in Penpot', '56'), ...screen('home-phone', 'Home phone', 390, 700, 'Design in Penpot', '32') } as Record<string, any>;
objects[ROOT_FRAME] = { ...objects[ROOT_FRAME], shapes: [...(objects[ROOT_FRAME].shapes ?? []), 'home-desktop', 'home-phone'] };

const color = ($value: string) => ({ $type: 'color', $value });
const PENPOT_FILE = {
  id: FILE_ID,
  name: 'Penpot kit',
  data: {
    pages: ['page-1'],
    pagesIndex: { 'page-1': { id: 'page-1', name: 'Kit', objects } },
    components: { checkbox: { id: 'checkbox', name: 'Checkbox', path: '', mainInstanceId: checkboxId, mainInstancePage: 'page-1' } },
    tokensLib: {
      $themes: [],
      $metadata: { tokenSetOrder: ['core'], activeThemes: [], activeSets: ['core'] },
      core: { color: { brand: color('#ff5a1f'), ink: color('#0f172a') }, radius: { md: { $type: 'borderRadius', $value: '8' } } }
    }
  }
};

const project = mkdtempSync(join(tmpdir(), 'penpot-screens-app-'));
cpSync(SOURCE, project, { recursive: true });
symlinkSync(MODULES, join(project, 'node_modules'));
writeFileSync(join(project, '.gitignore'), 'node_modules\n');
mkdirSync(join(project, '.feega'), { recursive: true });
writeFileSync(join(project, '.feega/settings.json'), JSON.stringify({}));
const home = mkdtempSync(join(tmpdir(), 'penpot-screens-home-'));

const asked: string[] = [];
const fake = createServer(async (req, res) => {
  const send = (status: number, body: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  for await (const _ of req) {
    void _;
  }
  asked.push(`${req.method} ${req.url} ${req.headers.authorization ?? ''}`);
  if (req.url === '/api/rpc/command/get-file') {
    return req.headers.authorization === `Token ${TOKEN}` ? send(200, PENPOT_FILE) : send(401, { type: 'authentication' });
  }
  if (req.url === '/api/v1/orgs') {
    return send(200, { orgs: [] });
  }
  send(200, {});
}).listen(FAKE_PORT);

const env = { ...process.env, FEEGA_HOME: home, FEEGA_WEB_URL: `http://127.0.0.1:${FAKE_PORT}`, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', HOME: home };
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
const created = ['src/routes/home/+page.svelte', 'src/lib/components/figma/Checkbox.svelte'];

await page.locator('[data-testid=design-system-mode]').click();
await page.locator('[data-testid=figma-open]').click();
await page.locator('[data-testid=import-source-penpot]').click();
await page.waitForTimeout(2 * SECONDS);
await page.locator('[data-testid=penpot-instance]').fill(`http://127.0.0.1:${FAKE_PORT}`);
await page.locator('[data-testid=penpot-key]').fill(TOKEN);
await page.locator('[data-testid=penpot-save-key]').click();
await page.locator('[data-testid=penpot-file]').fill(`http://127.0.0.1:${FAKE_PORT}/#/workspace?file-id=${FILE_ID}`);
await page.locator('[data-testid=penpot-read]').click();
await page.locator('[data-testid=penpot-tokens]').click();
await page.locator('[data-testid=figma-screen]').first().waitFor({ timeout: 60 * SECONDS });
await page.waitForTimeout(2 * SECONDS);
await shot('p1-screens.png');

assert.ok(asked.some((line) => line.endsWith(`Token ${TOKEN}`) && line.includes('get-file')));
assert.equal(await page.locator('[data-testid=figma-title]').textContent(), 'we found 1 screen and 1 component');
assert.equal(await page.locator('[data-testid=figma-screen]').count(), 1);
assert.equal(await page.locator('[data-testid=figma-screen]').first().locator('[data-testid=figma-screen-shot]').count(), 2);

await page.locator('[data-testid=figma-apply]').click();
await page.locator('[data-testid=figma-open-page]').waitFor({ timeout: 60 * SECONDS });
await page.waitForTimeout(SECONDS);
await shot('p2-done.png');
for (const path of created) {
  assert.ok(exists(path), `${path} written`);
}
assert.match(readFileSync(join(project, 'src/routes/home/+page.svelte'), 'utf8'), /Design in Penpot/);
assert.match(readFileSync(join(project, 'src/routes/home/+page.svelte'), 'utf8'), /@media \(max-width: 599px\)/);

await page.locator('[data-testid=figma-open-page]').click();
await page.waitForTimeout(12 * SECONDS);
await shot('p3-page-on-canvas.png');
await assertLiveHeading(page, '/home', 'Design in Penpot', { color: 'rgb(255, 255, 255)' });

await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
await page.waitForTimeout(6 * SECONDS);
await shot('p4-after-undo.png');
for (const path of created) {
  assert.ok(!exists(path), `${path} gone after one undo`);
}

await browser.close();
host.kill();
fake.close();
console.log('ok');
process.exit(0);
