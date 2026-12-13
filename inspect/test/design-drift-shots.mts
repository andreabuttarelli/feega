import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/design-system');
const SOURCE = fileURLToPath(new URL('./fixtures/design-drift', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 900;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'drift-shots-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(SETTLE_MS);

const shot = async (name: string) => {
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const scrollTo = async (testid: string) => {
  await page.locator(`[data-testid=${testid}]`).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
};

await page.locator('[data-testid=design-system-mode]').click();
await page.locator('[data-testid=drift-badge]').first().waitFor({ timeout: 20_000 });
await shot('1-colours-unlinked-badges');

await page.locator('[data-testid=drift-badge][data-token="--white"]').click();
await scrollTo('drift-list');
await shot('2-expanded-swatch-occurrences');

await page.locator('[data-testid=drift-link-all]').click();
await page.waitForTimeout(2000);
await page.evaluate(() => document.querySelector('[data-testid=design-panel] .gallery')?.scrollTo(0, 0));
await shot('3-after-link-all');

await scrollTo('typography');
await shot('4-typography-preview');

await page.locator('[data-testid=text-badge]').first().click();
await scrollTo('text-badge');
await shot('5-text-styles-unlinked');

await scrollTo('components');
await shot('6-components-detached-buttons');
process.exit(0);
