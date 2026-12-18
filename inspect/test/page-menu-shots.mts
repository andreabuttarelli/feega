import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ToView } from '../src/messages.ts';
import { Device, type BuyerPersona } from '../src/personas/persona.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2000;
const BAR_HEIGHT = 120;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'page-menu-shots-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const personas: BuyerPersona[] = [
  { slug: 'mia', name: 'Mia', role: 'Head of design', companyType: '12 person agency', goals: 'Compare the plans', frustrations: 'Hidden fees', techSavvy: 4, device: Device.Phone, patience: 2, priceSensitivity: 5, wouldPay: '20 euro', notes: '' },
  { slug: 'omar', name: 'Omar', role: 'Founder', companyType: 'Seed startup', goals: 'Ship a landing page', frustrations: 'Long onboarding', techSavvy: 3, device: Device.Desktop, patience: 4, priceSensitivity: 2, wouldPay: '50 euro', notes: '' }
];

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(SETTLE_MS);
await panel.reply({ kind: ToView.Personas, personas });
await page.waitForTimeout(500);

const shot = async (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

await page.screenshot({ path: join(SHOTS, '1-bar-rest.png'), clip: { x: 0, y: 0, width: 1440, height: BAR_HEIGHT } });

await page.locator('[data-testid=page-more]').click();
await page.locator('[data-testid=page-state]').waitFor();
assert.equal(await page.locator('[data-testid=review-as]').count(), 1);
await page.waitForTimeout(300);
await shot('2-menu-open');

await page.locator('[data-testid=review-as]').click();
await page.locator('[data-testid=review-as-item]').first().waitFor();
await page.waitForTimeout(300);
await shot('3-submenu-review-as');

await page.locator('[data-testid=page-state]').click();
await page.locator('[data-testid=page-state-item]').first().waitFor();
await page.waitForTimeout(300);
await shot('4-submenu-page-state');

await page.locator('[data-testid=page-state-item][data-state=loading]').click();
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '5-bar-state-forced.png'), clip: { x: 0, y: 0, width: 1440, height: BAR_HEIGHT } });

await panel.close();
