import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { LIGHT, DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS!;
const root = process.env.INSPECT_APP_ROOT!;
mkdirSync(OUT, { recursive: true });

for (const [name, theme] of [['dark', DARK], ['light', LIGHT]] as const) {
  const panel = await openPanel(root, theme);
  const { page } = panel;
  await page.locator('[data-testid=locale-switch]').waitFor({ timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.locator('[data-testid=locale-switch]').click();
  await page.locator('[data-testid=locale-item][data-locale=it]').click();
  await page.waitForTimeout(4000);
  const bar = page.locator('[data-testid=toolbar]');
  for (const [scale, factor] of [['css', '1x'], ['device', '2x']] as const) {
    await bar.screenshot({ path: join(OUT, `editor-${name}-closed-${factor}.png`), scale });
  }
  await page.locator('[data-testid=locale-switch]').click();
  await page.locator('[data-testid=locale-item]').first().waitFor();
  await page.waitForTimeout(300);
  const clip = { x: 0, y: 0, width: 1440, height: 200 };
  for (const [scale, factor] of [['css', '1x'], ['device', '2x']] as const) {
    await page.screenshot({ path: join(OUT, `editor-${name}-open-${factor}.png`), clip, scale });
  }
  await page.keyboard.press('Escape');
  await panel.close();
}
