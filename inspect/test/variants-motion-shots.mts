import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/variants-motion');
const ROOT = process.env.INSPECT_APP_ROOT!;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(ROOT);
const { page } = panel;
const shot = async (name: string) => {
  const target = name < '4' ? variants : motionSection;
  await target.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const file = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const variants = page.locator('[data-testid=component-block]');
const motionSection = page.locator('[data-testid=motion-section]');

await panel.pickAt('button');
await variants.waitFor({ timeout: 20_000 });
await page.waitForTimeout(500);
await shot('1-variants');
assert.equal(await variants.locator('[data-row=variant] select').inputValue(), 'outline');
assert.equal(await variants.locator('[data-row=size] [aria-checked=true]').getAttribute('data-option'), 'lg');
assert.ok(await variants.locator('[data-testid=edit-variant-styles]').isVisible());

await variants.locator('[data-row=variant] select').selectOption('ghost');
await page.waitForTimeout(1500);
assert.match(file('app/page.tsx'), /<Button variant="ghost" size="lg">/);
await shot('2-variant-changed');

await variants.locator('[data-row=variant] select').selectOption('default');
await page.waitForTimeout(1500);
assert.match(file('app/page.tsx'), /<Button size="lg">Get started/);
assert.doesNotMatch(file('app/page.tsx'), /variant="default"/);
await shot('3-variant-default-removed');

await variants.locator('[data-row=size] [data-option=sm]').click();
await page.waitForTimeout(1500);
assert.match(file('app/page.tsx'), /<Button size="sm">Get started/);

await panel.pickAt('h1');
await motionSection.waitFor({ timeout: 20_000 });
await page.waitForTimeout(500);
await shot('4-motion-framer');
assert.equal(await motionSection.locator('[data-field=duration]').inputValue(), '600');
assert.equal(await motionSection.locator('[data-row=trigger] [aria-checked=true]').getAttribute('data-option'), 'load');

await motionSection.locator('[data-field=duration]').fill('900');
await motionSection.locator('[data-field=duration]').press('Enter');
await motionSection.locator('[data-field=duration]').blur();
await page.waitForTimeout(1500);
assert.match(file('components/hero.tsx'), /duration: 0\.9/);

await motionSection.locator('[data-field=easing]').selectOption('expo-in-out');
await page.waitForTimeout(1500);
assert.match(file('components/hero.tsx'), /ease: \[0\.87, 0, 0\.13, 1\]/);

await motionSection.locator('[data-row=trigger] [data-option=in-view]').click();
await page.waitForTimeout(1500);
assert.match(file('components/hero.tsx'), /whileInView=\{\{ opacity: 1, y: 0 \}\}/);
await shot('5-motion-framer-edited');

await panel.pickAt('a[href="#more"]');
await motionSection.waitFor({ timeout: 20_000 });
await page.waitForTimeout(1000);
await shot('6-motion-tailwind');
assert.equal(await motionSection.locator('[data-field=duration]').inputValue(), '300');
await motionSection.locator('[data-field=duration]').fill('500');
await motionSection.locator('[data-field=duration]').press('Enter');
await motionSection.locator('[data-field=duration]').blur();
await page.waitForTimeout(2000);
assert.match(file('app/page.tsx'), /duration-500/);
await shot('7-motion-tailwind-edited');

await motionSection.locator('[data-testid=motion-section-replay]').click();
await page.waitForTimeout(800);
console.log('done');
await panel.close();
