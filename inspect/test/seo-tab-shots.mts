import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const COMPONENT = process.env.COMPONENT ?? 'SiteHeader';
const PAGE_ROW = process.env.PAGE_ROW ?? 'changelog';
const CMS_ROUTE = process.env.CMS_ROUTE ?? '/changelog';
const SETTLE_MS = 4000;
const SHORT_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page } = panel;
const shot = (name: string, of = '[data-testid="right-bar"]') => page.locator(of).first().screenshot({ path: join(SHOTS, name) });
const seoTab = page.locator('[data-testid="element-seo-tab"]');

await page.waitForTimeout(SETTLE_MS);
await panel.pickAt('h1');
await seoTab.click();
await page.locator('[data-testid="element-seo"]').waitFor();
await page.waitForTimeout(SHORT_MS);
const shownTitle = () => page.locator('[data-testid="seo-title"]').evaluate((el) => (el as HTMLInputElement).value || el.textContent || '');
assert.notEqual(await shownTitle(), '', 'a title computed in code shows its value');
await shot('20-seo-locked.png');
await page.locator('[data-testid="seo-network"][data-network="x"]').click();
await page.waitForTimeout(SHORT_MS);
assert.equal(await page.locator('[data-testid="seo-card"] img').evaluate((img) => (img as HTMLImageElement).naturalWidth > 0), true, 'the social card loads the page image');
await shot('20-seo-card.png');
await page.locator('[data-testid="seo-network"][data-network="google"]').click();

await page.locator('[data-testid="layers-tab"]').click();
await page.locator('[data-testid="page-row"]').filter({ hasText: PAGE_ROW }).first().click();
await page.waitForTimeout(SETTLE_MS);
await panel.pickAt('h1');
await seoTab.click();
await page.locator('[data-testid="element-seo"]').waitFor();
await page.waitForTimeout(SHORT_MS);
assert.deepEqual(await page.locator('[role="tab"][data-testid^="element-"]').allTextContents(), ['Style', 'SEO', 'Issues']);
await shot('20-seo-literal.png');

await page.getByRole('tab', { name: 'Layers' }).click();
await page.locator('[data-testid="layers"] .tree-name.component').filter({ hasText: COMPONENT }).first().dblclick();
await page.waitForTimeout(SETTLE_MS * 2);
await panel.pickAt('a');
await page.waitForTimeout(SHORT_MS);
assert.equal(await seoTab.count(), 0, 'no SEO tab on a component');

await page.locator('[data-mode=cms]').click();
await page.locator('[data-testid=collections-bar]').waitFor();
await page.waitForTimeout(SHORT_MS);
await page.locator(`[data-testid=collection-page][data-page="${CMS_ROUTE}"]`).click();
await page.locator('[data-testid=seo-form]').waitFor({ timeout: 30000 });
await page.waitForTimeout(SHORT_MS);
await page.locator('[data-testid=seo-form]').scrollIntoViewIfNeeded();
await shot('20-seo-cms.png', '[data-testid=cms-scroll], .cms-scroll');

await panel.close();
process.exit(0);
