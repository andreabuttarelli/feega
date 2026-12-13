import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('../../landing', import.meta.url));
const PAGE = process.env.PAGE_TITLE ?? 'Alternatives';
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(SITE, DARK);
const { page, frame } = panel;
await page.waitForTimeout(SETTLE_MS);
const settle = (ms = SETTLE_MS) => page.waitForTimeout(ms);
const shot = async (name: string) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await page.locator('[data-mode=cms]').click();
await page.locator('[data-testid=collections-bar]').waitFor();
await settle(1500);
console.log('pages', await page.locator('[data-testid=collection-page] .title').allTextContents());
await page.locator('[data-testid=collection-page]', { hasText: PAGE }).first().click();
await page.locator('[data-testid=page-form] input.input, [data-testid=page-form] textarea').first().waitFor({ timeout: 60000 });
await settle(4000);

const labels = await page.locator('[data-testid=page-form] .pf-field').evaluateAll((els) => els.map((e) => `${e.querySelector('label')?.textContent}|${(e.querySelector('input,textarea') as HTMLInputElement | null)?.value?.slice(0, 40)}|${e.classList.contains('locked')}`));
console.log(labels.join('\n'));
console.log('hidden marked', await page.locator('[data-testid=page-form] .pf-field.locked').count());
console.log('see buttons', await page.locator('[data-action=see]').count());
await page.locator('[data-testid=page-form] .pf-field').evaluateAll((els) => (els.find((e) => (e.querySelector('input') as HTMLInputElement | null)?.value.startsWith('back to top')) as HTMLElement).scrollIntoView({ block: 'center' }));
await shot('17-cms-fields');

const last = page.locator('[data-testid=page-form] .pf-field').last();
await last.scrollIntoViewIfNeeded();
await last.locator('[data-action=see]').click();
await settle(1500);
assert.equal(await page.locator('[data-testid=seen-outline]').count(), 1, 'the element is outlined in the preview');
const focused = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.id);
console.log('focused', focused, 'scrollY', await frame.locator('body').evaluate(() => window.scrollY));
await shot('17-cms-see');

const bar = await page.locator('[data-testid=strip] button').evaluateAll((els) => els.map((e) => e.getAttribute('title') ?? e.getAttribute('aria-label')));
console.log('bottom bar', bar);
assert.equal(await page.locator('[data-testid=logs-toggle], [data-testid=motion-toggle], [data-testid=comments-toggle]').count(), 0, 'no terminal, motion, comments');
await page.locator('[data-testid=strip]').screenshot({ path: join(SHOTS, '17-cms-bottombar-strip.png') });
await shot('17-cms-bottombar');

const before = await frame.locator('body').evaluate(() => window.scrollY);
const preview = (await page.locator('[data-testid=content-editor]').boundingBox())!;
await page.mouse.move(preview.x + 200, preview.y + 300);
await page.mouse.wheel(0, -600);
await settle(800);
const after = await frame.locator('body').evaluate(() => window.scrollY);
console.log('wheel', before, '->', after);
assert.notEqual(after, before, 'the wheel scrolls the preview');

await panel.close();
process.exit(0);
