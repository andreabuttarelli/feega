import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.DSF ??= '2';
process.env.CHROME_ARGS ??= '--force-device-scale-factor=2';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'interact-home-'));

const SETTLE_MS = 700;
const START_MS = 60_000;
const root = mkdtempSync(join(tmpdir(), 'interact-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', 'src', 'package.json');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel } = await import('./harness.mts');
const panel = await openPanel(root);
const { page } = panel;
const settle = () => page.waitForTimeout(SETTLE_MS);
const at = (id: string) => page.locator(`[data-testid=${id}]`).first();
const failures: string[] = [];

async function check(name: string, run: () => Promise<void>) {
  try {
    await run();
    console.log('ok', name);
  } catch (error) {
    failures.push(name);
    console.log('FAIL', name, (error as Error).message.replace(/\s+/g, ' '));
  }
}

await page.locator('[data-testid=canvas-frame] iframe[data-ready=true]').first().waitFor({ state: 'attached', timeout: START_MS });
await settle();

const app = () => page.frames().filter((frame) => frame !== page.mainFrame());
for (const frame of app()) {
  await frame.evaluate(() => {
    const seen = { clicks: 0 };
    Object.assign(window, { seen });
    document.addEventListener('click', () => seen.clicks++, true);
  }).catch(() => undefined);
}
const clicks = async () => (await Promise.all(app().map((frame) => frame.evaluate(() => (window as unknown as { seen?: { clicks: number } }).seen?.clicks ?? 0).catch(() => 0)))).reduce((sum, one) => sum + one, 0);
const pressPage = async () => {
  const frame = (await page.locator('[data-testid=canvas-frame]').first().boundingBox())!;
  const before = await clicks();
  await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height / 3);
  await settle();
  return (await clicks()) - before;
};

await check('interact sends the click to the page', async () => {
  await at('pill-interact').click({ timeout: 3000 });
  await settle();
  assert.equal(await pressPage(), 1);
  assert.equal(await at('pill-interact').getAttribute('aria-pressed'), 'true');
});

await check('hand keeps the click from the page', async () => {
  await at('pill-hand').click();
  await settle();
  assert.equal(await pressPage(), 0);
});

await check('edit selects instead of clicking the page', async () => {
  await at('pill-edit').click();
  await settle();
  assert.equal(await pressPage(), 0);
});

await check('I turns interact on and Escape goes back to the hand', async () => {
  await at('pill-hand').click();
  await page.keyboard.press('Escape');
  await page.keyboard.press('i');
  await settle();
  assert.equal(await pressPage(), 1);
  await page.keyboard.press('Escape');
  await settle();
  assert.equal(await pressPage(), 0);
});

process.env.SHOT && (await at('pill-interact').click({ timeout: 3000 }).then(settle, () => undefined), await page.screenshot({ path: process.env.SHOT }));
await panel.close();
process.exit(failures.length ? 1 : 0);
