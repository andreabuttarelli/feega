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
  await page.screenshot({ path: join(SHOTS, `${name}-${SUFFIX}.png`), clip: { x: 720, y: 0, width: 720, height: 56 } });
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

await page.keyboard.press('Escape');
await popover.waitFor({ state: 'detached' });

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
console.log('clean severity:', remaining, await page.locator('[data-testid=checks-summary]').textContent());

await panel.close();
