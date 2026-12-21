import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron, chromium, type ElectronApplication, type Page } from 'playwright';

const electronPath: string = createRequire(import.meta.url)('electron');
const DESKTOP = fileURLToPath(new URL('..', import.meta.url));
const OUT = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('../../inspect/test/fixtures/sveltekit-css', import.meta.url));
const MODULES = process.env.FIXTURE_MODULES ?? fileURLToPath(new URL('../../inspect/test/fixtures/sveltekit-css/node_modules', import.meta.url));
const CDP_PORT = process.env.CDP_PORT ?? '9341';
const LOAD_MS = 90_000;
const WINDOW = { w: 1700, h: 1000 };
mkdirSync(OUT, { recursive: true });

const project = mkdtempSync(join(tmpdir(), 'single-electron-'));
const userData = mkdtempSync(join(tmpdir(), 'single-user-'));
cpSync(SITE, project, { recursive: true });
symlinkSync(MODULES, join(project, 'node_modules'));

async function open(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--remote-debugging-port=' + CDP_PORT, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  const shell = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(size.w, size.h), WINDOW);
  await shell.waitForTimeout(4000);
  await shell.evaluate((dir) => (globalThis as any).feega.openDir(dir), project);
  await shell.waitForTimeout(12000);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${CDP_PORT}`);
  const find = async (): Promise<Page | null> => {
    for (const w of browser.contexts().flatMap((c) => c.pages())) {
      if ((await w.locator('[data-testid=page-mode-single]').count()) > 0) {
        return w;
      }
    }
    return null;
  };
  let page = await find();
  for (let i = 0; i < 90 && !page; i++) {
    await shell.waitForTimeout(1000);
    page = await find();
  }
  assert.ok(page, 'editor found');
  await page!.waitForFunction(() => document.querySelector('[data-testid="canvas-frame"] iframe[data-ready="true"]'), undefined, { timeout: LOAD_MS });
  await page!.waitForTimeout(3000);

  return { app, page: page! };
}

const frameBox = async (p: Page) => (await p.locator('[data-testid=canvas-frame]').first().boundingBox())!;
const settle = (p: Page, ms = 3500) => p.waitForTimeout(ms);
const chooseDevice = async (p: Page, label: string) => {
  await p.locator('[data-testid=device-button]').click();
  await p.locator('.device-row').filter({ has: p.getByText(label, { exact: true }) }).first().click();
  await settle(p);
};

const first = await open();
{
  const p = first.page;
  const shot = (name: string) => p.screenshot({ path: join(OUT, `${name}.png`) });
  assert.equal(await p.locator('[data-testid=page-mode-canvas]').getAttribute('aria-pressed'), 'true', 'a fresh project starts on the canvas');
  await p.locator('[data-testid=page-mode-single]').click();
  await settle(p, 5000);
  const shell = (await p.locator('[data-testid=pages-canvas]').boundingBox())!;
  const open0 = await frameBox(p);
  console.log('full size, bars open', shell, open0);
  assert.ok(Math.abs(open0.width - shell.width) < 1, 'default is Full size');
  await shot('electron-1-full-size-bars-open');

  await p.locator('[data-testid=left-toggle]').click();
  await p.locator('[data-testid=bar-toggle]').click();
  await settle(p, 2500);
  const closed = await frameBox(p);
  assert.ok(closed.width > open0.width + 100, 'frame grows when the bars close');
  await shot('electron-2-full-size-bars-closed');
  await p.locator('[data-testid=left-toggle]').click();
  await p.locator('[data-testid=bar-toggle]').click();
  await settle(p, 2500);
  assert.ok(Math.abs((await frameBox(p)).width - open0.width) < 2, 'frame shrinks when the bars open');

  const card = p.frameLocator('[data-testid=pages-canvas] iframe').first();
  const heading = card.locator('h1').first();
  await heading.waitFor({ timeout: 30_000 });
  assert.ok(Math.abs(open0.height - shell.height) < 2, 'the page fills the whole stage height, no band under it');
  const frameNow = await frameBox(p);
  const ends = card.getByText('Hello world');
  await p.mouse.move(frameNow.x + frameNow.width / 2, frameNow.y + frameNow.height / 2);
  await p.mouse.wheel(0, 20000);
  await p.waitForTimeout(1200);
  const last = (await ends.boundingBox())!;
  console.log('last element', last, 'frame bottom', frameNow.y + frameNow.height);
  assert.ok(last.y + last.height <= frameNow.y + frameNow.height + 1, 'the end of the page ends at the docked bar');
  await card.locator('body').evaluate((body) => {
    const fixed = body.ownerDocument.createElement('div');
    fixed.id = 'feega-test-fixed';
    fixed.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:24px;background:#e11';
    body.append(fixed);
  });
  const pinned = (await card.locator('#feega-test-fixed').boundingBox())!;
  assert.ok(Math.abs(pinned.y + pinned.height - (frameNow.y + frameNow.height)) < 2, 'a fixed bottom element sits on the bottom edge of the frame');
  await shot('electron-3a-scrolled-to-end-fixed-bottom');
  await card.locator('#feega-test-fixed').evaluate((el) => el.remove());
  const strip = (await p.locator('[data-testid=strip]').boundingBox())!;
  const view = (await p.locator('[data-testid=pages-canvas]').boundingBox())!;
  console.log('strip', strip, 'view', view);
  assert.ok(Math.abs(strip.x - view.x) < 2 && Math.abs(strip.width - view.width) < 2, 'the bar is as wide as the page view');
  assert.ok(Math.abs(strip.y - (view.y + view.height)) < 2, 'the bar sits right under the page');
  await p.locator('[data-testid=more-toggle]').click();
  await p.waitForTimeout(600);
  await shot('electron-3b-more-menu');
  await p.keyboard.press('Escape');
  await p.locator('[data-testid=ask-agent-bar]').click();
  await p.waitForTimeout(1200);
  await shot('electron-3c-ask-open');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(500);
  await first.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(820, 900));
  await p.waitForTimeout(2500);
  await shot('electron-3d-narrow-window');
  await first.app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(size.w, size.h), WINDOW);
  await p.waitForTimeout(2500);
  await p.mouse.wheel(0, -20000);
  await p.waitForTimeout(800);
  const box = await frameBox(p);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.wheel(0, 60);
  await p.waitForTimeout(900);
  await heading.click();
  await p.waitForTimeout(1000);
  await p.mouse.wheel(0, 80);
  await p.waitForTimeout(900);
  const outline = (await p.locator('[data-testid=pick-outline]').first().boundingBox())!;
  const element = (await heading.boundingBox())!;
  console.log('outline', outline, 'element', element);
  assert.ok(Math.abs(outline.y - element.y) < 4 && Math.abs(outline.x - element.x) < 4, 'the outline follows its element while the page scrolls');
  await shot('electron-3-selected-after-scroll');

  const inputs = await p.locator('[data-testid=right-bar] input').evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value));
  const at = inputs.findIndex((v) => /^\d+$/.test(v) && Number(v) >= 30);
  const size = p.locator('[data-testid=right-bar] input').nth(at);
  await size.fill('64');
  await size.press('Enter');
  await p.waitForTimeout(1500);
  assert.equal(await heading.evaluate((el) => getComputedStyle(el).fontSize), '64px', 'edit lands');
  await size.fill('48');
  await size.press('Enter');
  await p.waitForTimeout(1200);

  await chooseDevice(p, 'Phone');
  assert.equal(Math.round((await frameBox(p)).width), 390, 'phone is 390 wide');
  assert.ok(Math.abs((await frameBox(p)).height - shell.height) < 2, 'a phone uses the full stage height');
  await shot('electron-4-single-phone');
  await p.locator('[data-testid=device-button]').click();
  await p.waitForTimeout(500);
  await shot('electron-5-device-menu');
  await p.keyboard.press('Escape');
  await chooseDevice(p, 'iPhone 15');
  await settle(p, 1000);
  await p.locator('[data-testid=page-play]').click();
  await p.waitForTimeout(2500);
  await p.locator('[data-testid=play-bar] [data-testid=device-button]').click();
  await p.waitForTimeout(800);
  const row = (await p.locator('.device-row').first().boundingBox())!;
  const covered = await p.evaluate(({ x, y }) => !document.elementFromPoint(x, y)?.closest('.dropdown-menu'), { x: row.x + 10, y: row.y + 10 });
  assert.equal(covered, false, 'the device menu opens in front of Play');
  await shot('electron-5b-play-menu');
  await p.keyboard.press('Escape');
  await p.locator('[data-testid=play-bar]').getByText('Back to edit').click().catch(() => undefined);
  await p.waitForTimeout(1500);
}
console.log('first run done');
await first.app.close().catch(() => undefined);
await new Promise((done) => setTimeout(done, 8000));

const second = await open();
{
  const p = second.page;
  assert.equal(await p.locator('[data-testid=page-mode-single]').getAttribute('aria-pressed'), 'true', 'the mode is restored after reopening');
  await p.waitForTimeout(2500);
  assert.equal(Math.round((await frameBox(p)).width), 393, 'the device (iPhone 15) is restored after reopening');
  await p.screenshot({ path: join(OUT, 'electron-6-restored-after-reopen.png') });
  await chooseDevice(p, 'Full');
  const shell = (await p.locator('[data-testid=pages-canvas]').boundingBox())!;
  assert.ok(Math.abs((await frameBox(p)).width - shell.width) < 1, 'back to Full size in one pick');
}
await second.app.close().catch(() => undefined);
process.exit(0);
