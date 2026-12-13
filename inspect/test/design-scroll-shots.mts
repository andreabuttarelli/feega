import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SITE = fileURLToPath(new URL('../../landing', import.meta.url));
const ROUTES = ['/', '/features', '/alternatives', '/integrations'];
const WHEELS = 60;
const DELTA = 15;
const WHEEL_GAP_MS = 16;
const SETTLE_MS = 12000;
const DRAIN_MS = 1500;
const MIN_SHARE = 0.9;

const panel = await openPanel(SITE, DARK);
const { page, frame } = panel;
await page.waitForTimeout(SETTLE_MS);
const design = () => page.getByRole('radio', { name: 'Design', exact: true }).last().click();

const box = (await page.locator('[data-testid=app-frame]').boundingBox())!;
const at = [box.x + box.width / 2, box.y + box.height / 2];
const scrollY = () => frame.locator('body').evaluate('window.scrollY') as Promise<number>;

const burst = () =>
  page.evaluate(
    async ([x, y, wheels, delta, gap]) => {
      const target = document.elementFromPoint(x, y)!;
      for (let i = 0; i < wheels; i++) {
        target.dispatchEvent(new WheelEvent('wheel', { deltaY: delta, bubbles: true, cancelable: true, clientX: x, clientY: y }));
        await new Promise((resolve) => setTimeout(resolve, gap));
      }
    },
    [...at, WHEELS, DELTA, WHEEL_GAP_MS]
  );

for (const route of ROUTES) {
  await page.getByRole('radio', { name: 'Navigate', exact: true }).last().click();
  if (await page.locator('[data-testid=address-path]').count()) {
    await page.locator('[data-testid=address-path]').click();
  }
  await page.locator('[data-testid=address]').fill(route);
  await page.locator('[data-testid=address]').press('Enter');
  await page.waitForTimeout(SETTLE_MS);
  await design();
  await page.mouse.move(at[0], at[1]);
  const before = await scrollY();
  await burst();
  await page.waitForTimeout(DRAIN_MS);
  const moved = (await scrollY()) - before;
  console.log(JSON.stringify({ route, sent: WHEELS * DELTA, moved }));
  assert.ok(moved >= WHEELS * DELTA * MIN_SHARE, `design scroll on ${route} moves what the wheel sent`);
}

await panel.close();
process.exit(0);
