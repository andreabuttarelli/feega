import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const PREFIX = process.env.PREFIX ?? 'run';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(process.env.INSPECT_APP_ROOT!);
const { page, frame } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${PREFIX}-${name}.png`) });
const wait = (ms: number) => page.waitForTimeout(ms);

async function choose(scheme: 'light' | 'dark') {
  const toggle = page.locator('[data-testid=scheme-button]');
  if (await toggle.count()) {
    const label = scheme === 'dark' ? 'Dark theme' : 'Light theme';
    for (let i = 0; i < 3 && (await toggle.getAttribute('aria-label')) !== label; i++) {
      await toggle.click();
    }
    return;
  }
  await page.locator('[data-testid=theme-bar] .trigger').click();
  await page.locator(scheme === 'dark' ? '[data-theme-item=dark]' : '[data-theme-item=default]').click();
}

await wait(2500);
await shot('page-light');
await choose('dark');
await wait(1500);
await shot('page-dark');
console.log('page html class', await frame.locator('html').evaluate((el) => el.className));
await choose('light');
await wait(800);

await page.locator('[data-testid="components-tab"]').click();
await page.locator('[data-testid="components"] [aria-expanded], [data-testid="component-row"]').first().waitFor({ timeout: 60000 });
for (let pass = 0; pass < 3; pass++) {
  await page.locator('[data-testid="components"] [aria-expanded="false"]').evaluateAll((f) => f.forEach((x) => (x as HTMLElement).click())).catch(() => undefined);
  await wait(800);
}
await wait(1000);
await shot('components-tab');
await page.locator('[data-testid="component-row"]').first().waitFor({ timeout: 30000 });
await page.locator(`[data-testid="component-row"][data-name="${process.env.COMPONENT ?? 'Callout'}"]`).first().click();
await wait(7000);
await shot('focus-light');
const focusClass = () => frame.locator('#feega-focus').evaluate((f) => (f as HTMLIFrameElement).contentDocument?.documentElement.className).catch(() => 'n/a');
console.log('focus html class (light)', await focusClass());
await choose('dark');
await wait(3000);
await shot('focus-dark');
console.log('focus html class (dark)', await focusClass(), '| page html', await frame.locator('html').evaluate((el) => el.className));
await choose('light');
await wait(2000);
await shot('focus-light-again');
console.log('focus html class (light again)', await focusClass());
await panel.close();
