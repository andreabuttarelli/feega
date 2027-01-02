import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator } from 'playwright';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'notices-home-'));

const SHOTS = process.env.SHOTS_DIR ?? mkdtempSync(join(tmpdir(), 'notices-shots-'));
const READY_MS = 45_000;
const STEP_MS = 10_000;
const HEAVY_DPR = 8;
const MISSING_FONT = 'Nowhere Sans';
const CLOUD = { kind: 'cloud-newer', view: { project: 'p1', url: 'https://oh.feega.app/app/sandbox/p1', rev: 'rev1' } };
const WIDTHS = [1500, 1000];
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'notices-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
appendFileSync(join(root, 'src/routes/+page.svelte'), `\n<svelte:head><link rel="stylesheet" href="/missing-font.css" /></svelte:head>\n`);
mkdirSync(join(root, 'static'), { recursive: true });
writeFileSync(join(root, 'static/missing-font.css'), `h1 { font-family: '${MISSING_FONT}' !important; }`);
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel } = await import('./harness.mts');
const panel = await openPanel(root);
const { page } = panel;
page.setDefaultTimeout(STEP_MS);
await page.setViewportSize({ width: WIDTHS[0]!, height: 900 });
await page.getByTestId('action-pill').first().waitFor({ timeout: READY_MS });
await page.evaluate((dpr) => Object.defineProperty(window, 'devicePixelRatio', { get: () => dpr }), HEAVY_DPR);
await page.setViewportSize({ width: WIDTHS[0]! - 1, height: 900 });

const line = page.getByTestId('notice-line');
const font = page.getByTestId('font-notice');
const pill = page.getByTestId('action-pill').first();
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

async function boxesOf(all: Locator) {
  const boxes = await Promise.all((await all.all()).map((one) => one.boundingBox()));

  return boxes.filter((box) => box !== null);
}

async function assertClear(name: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(500);
    await shot(`${name}-${width}`);
    const notices = [...(await boxesOf(line)), ...(await boxesOf(font))];
    const bar = (await pill.boundingBox())!;
    assert.equal(notices.length, 1, `${name} at ${width}px: one notice at a time, got ${notices.length}`);
    const [box] = notices;
    const apart = box!.y + box!.height <= bar.y || box!.y >= bar.y + bar.height || box!.x + box!.width <= bar.x || box!.x >= bar.x + bar.width;
    assert.ok(apart, `${name} at ${width}px: the notice is clear of the canvas bar`);
  }
}

try {
  await line.filter({ hasText: 'pages use a lot of memory' }).waitFor({ timeout: READY_MS });
  await page.evaluate((message) => window.postMessage(message, '*'), CLOUD);
  await line.filter({ hasText: 'Newer work is in Cloud' }).waitFor();
  await assertClear('1-cloud');

  await line.getByTestId('notice-close').click();
  await line.filter({ hasText: 'pages use a lot of memory' }).waitFor();
  assert.equal(await line.filter({ hasText: 'Newer work is in Cloud' }).count(), 0, 'closing removes the Cloud notice');
  await assertClear('2-page-height');

  await line.getByTestId('notice-close').click();
  await font.waitFor({ timeout: READY_MS });
  assert.equal(await line.count(), 0, 'closing removes the page height notice');
  await assertClear('3-font');

  await font.getByRole('button', { name: /close|dismiss/i }).click();
  await font.waitFor({ state: 'detached' });
  await shot('4-none');
  console.log('PASS');
} catch (error) {
  await shot('failed');
  console.error(error);
  process.exitCode = 1;
}
await panel.close();
process.exit();
