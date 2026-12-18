import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ToView } from '../src/messages.ts';
import { Device, type BuyerPersona } from '../src/personas/persona.ts';
import { ReviewStatus, type ReviewNote } from '../src/personas/reviews.ts';
import { Severity } from '../src/webview/swarm-scenario.ts';
import { DARK, openPanel, pageMenu } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2000;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'personas-shots-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const personas: BuyerPersona[] = [
  { slug: 'mia', name: 'Mia', role: 'Head of design', companyType: '12 person agency', goals: 'Compare the plans', frustrations: 'Hidden fees, slow pages', techSavvy: 4, device: Device.Phone, patience: 2, priceSensitivity: 5, wouldPay: '20 euro a month', notes: 'Reads docs first.' },
  { slug: 'omar', name: 'Omar', role: 'Founder', companyType: 'Seed stage startup', goals: 'Ship a landing page this week', frustrations: 'Long onboarding', techSavvy: 3, device: Device.Desktop, patience: 4, priceSensitivity: 2, wouldPay: '50 euro a month', notes: '' },
  { slug: 'lea', name: 'Lea', role: 'Marketing lead', companyType: 'Retail brand', goals: 'Edit copy without a developer', frustrations: 'Jargon', techSavvy: 1, device: Device.Tablet, patience: 3, priceSensitivity: 3, wouldPay: '30 euro a month', notes: '' }
];

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(SETTLE_MS);
const shot = async (name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

const source = (await panel.frame.locator('[data-feega-src]').first().getAttribute('data-feega-src'))!;
const withoutColumn = source.split(':').slice(0, 2).join(':');
const notes: ReviewNote[] = [
  { id: 'n1', route: '/', persona: 'mia', device: 'phone', source: withoutColumn, text: 'I cannot tell what this does in the first second.', severity: Severity.Friction, status: ReviewStatus.Open, at: 1 },
  { id: 'n2', route: '/pricing', persona: 'omar', text: 'No price on the page, I would leave.', severity: Severity.Blocker, status: ReviewStatus.MaybeFixed, at: 2 }
];
await panel.reply({ kind: ToView.Personas, personas });
await panel.reply({ kind: ToView.Reviews, notes });
await page.waitForTimeout(800);

assert.equal(await page.locator('[data-testid=review-pin]').count(), 1, 'one note is pinned to its element on the page');
await shot('1-design-pin');
await page.locator('[data-testid=review-pin] button').click();
await page.waitForTimeout(300);
assert.equal(await page.locator('[data-testid=review-card]').count(), 1, 'the pin opens its note');
await shot('2-design-pin-open');

await page.locator('[data-testid=page-more]').click();
assert.equal(await page.locator('[data-testid=review-as]').count(), 1, 'Review as is in the page menu');
await page.locator('[data-testid=review-as]').click();
await page.waitForTimeout(300);
assert.equal(await page.locator('[data-testid=review-as-item]').count(), 3, 'one entry per persona');
await shot('3-review-as-menu');
await page.keyboard.press('Escape');

await page.locator('[data-testid=personas-mode]').click();
await page.locator('[data-testid=personas-screen]').waitFor();
assert.equal(await page.locator('[data-testid=persona-card]').count(), 3);
await page.mouse.move(5, 5);
await shot('5-personas-gallery');

const card = page.locator('[data-testid=persona-card]').first();
await card.hover();
const box = (await card.boundingBox())!;
const FRAME_MS = 20;
const FRAMES = 90;
const framesDir = join(SHOTS, 'idle-frames');
mkdirSync(framesDir, { recursive: true });
for (let i = 0; i < FRAMES; i++) {
  await page.screenshot({ path: join(framesDir, `f${String(i).padStart(3, '0')}.png`), clip: { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: box.height + 20 } });
  await page.waitForTimeout(FRAME_MS);
}
await shot('6-personas-hover');

await card.click();
await page.locator('[data-testid=persona-editor]').waitFor();
assert.equal(await page.locator('[data-testid=persona-editor]').count(), 1, 'click opens the editor');
await shot('7-personas-editor');

await page.locator('[data-testid=persona-role]').fill('VP of design');
await page.locator('[data-testid=persona-role]').blur();
await page.waitForTimeout(300);
await shot('8-personas-edited');

await page.keyboard.press('Escape');
await page.waitForTimeout(200);
assert.equal(await page.locator('[data-testid=persona-editor]').count(), 0, 'Esc closes the editor');

console.log('personas shots ok');
await panel.close();
process.exit(0);
