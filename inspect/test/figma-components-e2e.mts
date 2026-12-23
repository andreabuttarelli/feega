import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import { designSystem, extrasFile, messyFile } from '../../packages/figma-components/src/fixtures';
import { studioFile, studioTokens } from '../../packages/figma-components/src/fixtures-studio';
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
const FAKE_PORT = 5491;
const EDITOR_PORT = 5493;
const SECONDS = 1000;
const LIBRARY = 'src/lib/components/figma';
const FILES = { Design222: designSystem(), Messy111: messyFile(), Extras333: extrasFile(), Studio444: studioFile() };
const link = (key: string) => `https://www.figma.com/design/${key}/Fixture`;
mkdirSync(SHOTS, { recursive: true });

function png(size: number): Buffer {
  const crc = (buffer: Buffer) => {
    let c = ~0;
    for (const byte of buffer) {
      c ^= byte;
      for (let k = 0; k < 8; k++) {
        c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
      }
    }

    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));

    return Buffer.concat([length, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = y * (size * 3 + 1) + 1 + x * 3;
      rows[at] = 255 - Math.round((x / size) * 229);
      rows[at + 1] = 81 + Math.round((x / size) * 5);
      rows[at + 2] = Math.round((x / size) * 255);
    }
  }

  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const IMAGE = png(96);
const imageUrl = `http://127.0.0.1:${FAKE_PORT}/img/a1b2c3d4.png`;
const composio = fakeComposio({ files: FILES, images: { a1b2c3d4: imageUrl } });
const port = composioFigma({ apiKey: 'fake', fetcher: composio.fetcher });

const project = mkdtempSync(join(tmpdir(), 'figma-components-app-'));
cpSync(SOURCE, project, { recursive: true });
symlinkSync(MODULES, join(project, 'node_modules'));
writeFileSync(join(project, '.gitignore'), 'node_modules\n');
mkdirSync(join(project, '.feega'), { recursive: true });
writeFileSync(join(project, '.feega/settings.json'), JSON.stringify({ 'feegaInspect.figmaComponents': true, 'feegaInspect.penpot': true }));
writeFileSync(
  join(project, 'src/lib/Action.svelte'),
  `<script lang="ts">\n  let { intent = "main", text = "Go" }: { intent?: "main" | "calm"; text?: string } = $props();\n</script>\n\n<button class="action {intent}">{text}</button>\n`
);

writeFileSync(join(project, "src/lib/Avatar.svelte"), `<script lang="ts">\n  let { size = "sm", tone = "blue" }: { size?: "sm" | "lg"; tone?: "blue" | "amber" } = $props();\n</script>\n\n<span class="avatar {size} {tone}"></span>\n`);
const home = mkdtempSync(join(tmpdir(), 'figma-components-home-'));
mkdirSync(join(home, '.config/feega'), { recursive: true });
writeFileSync(join(home, '.config/feega/session.json'), JSON.stringify({ access_token: 'fake', refresh_token: 'fake', expires_at: Math.floor(Date.now() / SECONDS) + 86400, user: { id: 'u1', email: 'ada@example.com' } }));

const asked: string[] = [];
const fake = createServer(async (req, res) => {
  asked.push(`${req.method} ${req.url}`);
  const send = (status: number, body: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  if (req.url === '/img/a1b2c3d4.png') {
    res.writeHead(200, { 'content-type': 'image/png' }).end(IMAGE);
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
    return send(200, { outcome: 'ok', tokens: fileKeyOf(String(body.file)) === 'Studio444' ? studioTokens : [{ name: '--brand', kind: 'color', value: '#ff5100' }] });
  }
  if (route === 'POST /api/v1/figma/components') {
    const key = fileKeyOf(String(body.file));
    await new Promise((resolve) => setTimeout(resolve, 1500));

    return send(200, await importComponents(port, 'org-1', key!));
  }
  send(200, {});
}).listen(FAKE_PORT);

const env = { ...process.env, FEEGA_HOME: home, FEEGA_WEB_URL: `http://127.0.0.1:${FAKE_PORT}`, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
const host = spawn(process.execPath, [CLI, project, '--no-open', '--port', String(EDITOR_PORT)], { env, stdio: ['ignore', 'pipe', 'pipe'] });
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

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 2 });
await page.goto(url);
await page.waitForTimeout(6 * SECONDS);
await page.screenshot({ path: join(SHOTS, '0-start.png') });

const read = async (key: string, reading?: string) => {
  await page.locator('[data-testid=figma-file]').fill(link(key));
  await page.locator('[data-testid=figma-read]').click();
  if (reading) {
    await page.locator('[data-testid=figma-reading]').waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(SHOTS, reading) });
  }
  await page.locator('[data-testid=figma-component]').first().waitFor({ timeout: 60 * SECONDS });
  await page.waitForTimeout(SECONDS);
};
const open = async () => {
  await page.locator('[data-testid=design-system-mode]').click();
  await page.locator('[data-testid=figma-open]').click();
  await page.locator('[data-testid=import-source-figma]').click();
};

if (!(await page.locator('[data-testid=components-tab]').isVisible())) {
  await page.mouse.click(WIDTH * 0.37, 20);
  await page.waitForTimeout(SECONDS);
}
if (!(await page.locator('[data-testid=components-tab]').isVisible())) {
  await page.locator('[data-testid=left-toggle]').click();
  await page.waitForTimeout(SECONDS);
  if (!(await page.locator('[data-testid=components-tab]').isVisible())) {
    await page.locator('[data-testid=left-toggle]').click();
    await page.waitForTimeout(SECONDS);
  }
}
await page.locator('[data-testid=import-design]:visible').waitFor();
await page.screenshot({ path: join(SHOTS, 'a-pages-header.png') });
await page.locator('[data-testid=components-tab]').dispatchEvent('click');
await page.locator('[data-testid=import-design]:visible').waitFor();
await page.screenshot({ path: join(SHOTS, 'b-components-header.png') });
await page.locator('[data-testid=import-design]:visible').dispatchEvent('click');
await page.locator('[data-testid=import-source]').waitFor();
await page.screenshot({ path: join(SHOTS, 'c-choice.png') });
await page.locator('[data-testid=import-source-figma]').click();
await page.locator('[data-testid=figma-file]').waitFor();
await page.screenshot({ path: join(SHOTS, 'd-link.png') });
await page.locator('[data-testid=figma-close]').click();
await open();
await read('Extras333');
const action = page.locator('[data-testid=figma-component]').filter({ has: page.locator('.name', { hasText: /^Action$/ }) });
assert.equal(await action.getAttribute('data-action'), 'link');
assert.equal(await page.locator('[data-testid=figma-apply]').count(), 0);
assert.match(await page.locator('[data-testid=figma-questions]').innerText(), /1 question left/);
await page.locator('[data-testid=figma-questions]').click();
await page.locator('[data-testid=figma-mapping]').waitFor();
await page.screenshot({ path: join(SHOTS, 'f-uncertain.png') });
await page.locator('[data-testid=figma-map-value]').nth(0).selectOption('calm');
await page.waitForTimeout(SECONDS);
await page.locator('[data-testid=figma-apply]').waitFor();
await page.locator('[data-testid=figma-apply]').click();
await page.locator('[data-testid=figma-applied]').waitFor({ timeout: 30 * SECONDS });
const links = JSON.parse(readFileSync(join(project, '.feega/figma-links.json'), 'utf8'));
assert.equal(Object.keys(links.links).length, 1);
const banner = readFileSync(join(project, LIBRARY, 'Banner.svelte'), 'utf8');
assert.match(banner, /<Action /);
assert.deepEqual(readFileSync(join(project, 'static/figma/a1b2c3d4.png')), IMAGE);
await page.screenshot({ path: join(SHOTS, 'g-done.png') });
await page.locator('[data-testid=figma-done]').click();

await open();
await read('Messy111');
await page.screenshot({ path: join(SHOTS, 'e-grid.png') });
await page.locator('[data-testid=figma-component-open]').first().click();
await page.locator('[data-testid=figma-variants]').waitFor();
await page.screenshot({ path: join(SHOTS, 'e2-variants.png') });
await page.locator('[data-testid=figma-close]').click();

await open();
await read('Design222');
await page.locator('[data-testid=figma-apply]').click();
await page.locator('[data-testid=figma-applied]').waitFor({ timeout: 30 * SECONDS });
await page.locator('[data-testid=figma-done]').click();
const button = readFileSync(join(project, LIBRARY, 'Button.svelte'), 'utf8');
assert.match(button, /variant = "primary"/);
await page.locator('[data-testid=editor-modes] [data-mode=design]').click();
await page.locator('[data-testid=components-tab]').dispatchEvent('click');
const row = page.locator('[data-testid=component-row][data-name=Button]');
await row.waitFor({ timeout: 30 * SECONDS });
await page.mouse.dblclick(Math.round(WIDTH * 0.604), Math.round(HEIGHT * 0.487));
await page.waitForTimeout(3 * SECONDS);
await row.hover();
await row.locator('[data-testid=component-insert]').click();
await page.waitForTimeout(10 * SECONDS);
const dropped = readFileSync(join(project, 'src/routes/+page.svelte'), 'utf8');
assert.match(dropped, /<Button variant="primary" \/>/);
assert.match(dropped, /import Button from '\$lib\/components\/figma\/Button\.svelte';/);
await page.screenshot({ path: join(SHOTS, '6-on-page.png') });
await page.locator('[data-testid=editor-modes] [data-mode=design]').dispatchEvent('click');
await open();
await read('Studio444', 'h0-studio-reading.png');
await page.screenshot({ path: join(SHOTS, 'h1-studio-grid.png') });
assert.equal(await page.locator('[data-testid=figma-questions]').count(), 0);
await page.locator('[data-testid=figma-chip]').first().click();
await page.locator('[data-testid=figma-panel]').waitFor();
await page.waitForTimeout(SECONDS);
await page.screenshot({ path: join(SHOTS, 'h3-studio-match.png') });
await page.locator('[data-testid=figma-panel-close]').click();
await page.locator('[data-testid=figma-apply]').click();
await page.locator('[data-testid=figma-applied]').waitFor({ timeout: 30 * SECONDS });
await page.waitForTimeout(SECONDS);
await page.screenshot({ path: join(SHOTS, 'h4-studio-done.png') });
await page.locator('[data-testid=figma-done]').click();
console.log('server saw:', asked.filter((line) => line.includes('figma')).join(', '));

await browser.close();
host.kill();
fake.close();
console.log('ok');
process.exit(0);
