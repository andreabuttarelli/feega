import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Framework, Origin, SeoKey } from '@feega/site-text/seo/index';
import { ToView } from '../src/messages.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SUFFIX = process.env.LIGHT ? 'light' : 'dark';
const SITE = fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 1500;
const seoOf = (values: Partial<Record<SeoKey, string>>) => ({ framework: Framework.SvelteKit, file: 'src/routes/+page.svelte', fields: Object.values(SeoKey).map((key) => ({ key, value: values[key] ?? '', origin: values[key] ? Origin.Page : Origin.Absent, file: null, note: '' })) });
const COMPLETE = seoOf({ [SeoKey.Title]: 'Northwind Coffee', [SeoKey.Description]: 'Small batch coffee.', [SeoKey.Image]: '/og.png', [SeoKey.Video]: '/og.mp4' });
const ALL_FILES = ['AGENTS.md', 'DESIGN.md', 'LESSONS.md', 'CONTEXT.md', 'public/llms.txt', 'public/robots.txt', 'public/sitemap.xml'];
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'checks-topbar-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const panel = await openPanel(root, process.env.LIGHT ? LIGHT : DARK);
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);

const button = page.locator('[data-testid=checks-button]');
const popover = page.locator('[data-testid=checks-popover]');
const shot = async (name: string) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`) });
};
const bar = async (name: string) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`), clip: { x: 0, y: 0, width: 1440, height: 56 } });
};
const menuShot = async (name: string, area: { x: number; y: number; width: number; height: number }) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`), clip: area });
};

const feed = async (seo: ReturnType<typeof seoOf>, paths: string[]) => {
  await panel.reply({ kind: ToView.AuditPaths, paths });
  await panel.reply({ kind: ToView.Seo, route: '/', seo });
  await page.waitForTimeout(400);
};

assert.equal(await page.locator('[data-testid=checks-tab]').count(), 0, 'no Checks tab in the right bar');
assert.equal(await button.count(), 1, 'indicator in the top bar');
assert.equal(await popover.count(), 0, 'closed by default');

await feed(seoOf({ [SeoKey.Description]: 'x'.repeat(200) }), []);
assert.equal(await button.getAttribute('data-severity'), 'error', 'missing title is an error');
await bar('1-topbar-issues');
await shot('2-full-issues-closed');

await button.click();
await popover.waitFor();
await shot('3-popover-issues');
await menuShot('3b-popover-issues-crop', { x: 0, y: 0, width: 720, height: 560 });

await page.keyboard.press('Escape');
await popover.waitFor({ state: 'detached' });

const inAddress = await page.locator('form.address [data-testid=checks-button]').count();
assert.equal(inAddress, 1, 'checks badge sits inside the address bar');
assert.equal(await page.locator('[data-testid=peer-invite]').count(), 0, 'no invite plus in the bar');
assert.equal(await page.locator('[data-testid=handoff-button]').count(), 0, 'no standalone Handoff');
assert.equal(await page.locator('[data-testid=scheme-button]').count(), 1, 'one theme button');
assert.equal(await page.locator('[data-testid=device-button]').count(), 1, 'one device button');

await page.locator('[data-testid=device-button]').click();
await page.locator('[role=menuitem]').first().waitFor();
await menuShot('6-device-menu', { x: 640, y: 0, width: 800, height: 640 });
await page.keyboard.press('Escape');
await page.locator('[role=menuitem]').first().waitFor({ state: 'detached' });

const scheme = page.locator('[data-testid=scheme-button]');
const before = await scheme.getAttribute('aria-label');
await scheme.click();
assert.notEqual(await scheme.getAttribute('aria-label'), before, 'theme button cycles');
await scheme.click();
await scheme.click();
assert.equal(await scheme.getAttribute('aria-label'), before, 'three clicks return to the start');

await page.locator('[data-testid=share-button]').click();
await page.locator('[role=menuitem]').first().waitFor();
await menuShot('7-share-menu', { x: 1040, y: 0, width: 400, height: 240 });
await page.locator('[data-testid=share-item-handoff]').click();
await page.locator('[data-testid=handoff-popover]').waitFor();
await menuShot('8-share-handoff', { x: 900, y: 0, width: 540, height: 800 });
await page.keyboard.press('Escape');
await page.locator('[data-testid=handoff-popover]').waitFor({ state: 'detached' });

await page.locator('[data-testid=share-button]').click();
await page.locator('[data-testid=share-item-invite]').click();
await page.locator('[data-testid=share-popover]').waitFor();
await menuShot('9-share-invite', { x: 900, y: 0, width: 540, height: 800 });
await page.keyboard.press('Escape');
await page.locator('[data-testid=share-popover]').waitFor({ state: 'detached' });

await button.click();
await popover.waitFor();
await page.mouse.click(300, 600);
await popover.waitFor({ state: 'detached' });

await feed(COMPLETE, ALL_FILES);
const remaining = await button.getAttribute('data-severity');
await bar('4-topbar-clean');
await button.click();
await popover.waitFor();
await shot('5-popover-clean');
await page.keyboard.press('Escape');
await page.locator('[data-testid=page-state]').click();
await shot('10-state-menu');
await page.locator('[data-testid=page-state-item][data-state=loading]').click();
await page.waitForTimeout(SETTLE_MS);
await bar('11-topbar-state-forced');
await shot('12-full-state-forced');
assert.equal(await page.locator('[data-testid=forced-state-frame]').count(), 1, 'frame around the forced preview');
const label = await page.locator('[data-testid=forced-state-label]').boundingBox();
assert.ok(label);
await menuShot('13-state-label-closeup', { x: Math.max(0, label.x - 120), y: Math.max(0, label.y - 8), width: label.width + 240, height: 80 });
console.log('clean severity:', remaining, await button.getAttribute('data-severity'));

await page.locator('[data-testid=forced-state-reset]').click();
await page.waitForTimeout(400);
assert.equal(await page.locator('[data-testid=forced-state-frame]').count(), 0, 'cross returns to Default');

await panel.close();
