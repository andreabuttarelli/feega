import { expect, test } from '@playwright/test';

const WIDTHS = [1440, 1280, 1100, 1024, 1000, 960, 900, 820, 768, 390];
const MAX_CELL_HEIGHT = 700;
const LOAD_MS = 5_000;
const SETTLE_MS = 10_000;
const DRIFT_TOLERANCE = 2;

const cellHeights = () => Array.from(document.querySelectorAll('#bento .cell')).map((cell) => Math.round(cell.getBoundingClientRect().height));

const EARLY_MS = 500;
const AFTER_LOAD_MS = 3_000;
const RESIZE_SETTLE_MS = 1_000;
const RESIZE_DELTA = 40;
const GROWTH_WIDTHS = [1920, 1440, 1000, 390];

for (const width of GROWTH_WIDTHS) {
  test(`bento cells do not grow after load or a resize round trip at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.locator('#bento').scrollIntoViewIfNeeded();
    await page.waitForTimeout(EARLY_MS);
    const early = await page.evaluate(cellHeights);

    await page.waitForTimeout(AFTER_LOAD_MS);
    const afterLoad = await page.evaluate(cellHeights);

    await page.setViewportSize({ width: width + RESIZE_DELTA, height: 900 });
    await page.waitForTimeout(RESIZE_SETTLE_MS);
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(RESIZE_SETTLE_MS);
    const afterResize = await page.evaluate(cellHeights);

    for (const [index, height] of afterLoad.entries()) {
      expect(Math.abs(height - early[index]), `cell ${index} grew after load`).toBeLessThanOrEqual(DRIFT_TOLERANCE);
      expect(Math.abs(afterResize[index] - height), `cell ${index} grew after resize`).toBeLessThanOrEqual(DRIFT_TOLERANCE);
    }
  });
}

for (const width of WIDTHS) {
  test(`bento cells stay bounded and stable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.locator('#bento').scrollIntoViewIfNeeded();
    await page.waitForTimeout(LOAD_MS);

    const first = await page.evaluate(cellHeights);
    await page.waitForTimeout(SETTLE_MS);
    const later = await page.evaluate(cellHeights);

    expect(first.length).toBe(6);
    for (const [index, height] of later.entries()) {
      expect(height, `cell ${index}`).toBeLessThanOrEqual(MAX_CELL_HEIGHT);
      expect(Math.abs(height - first[index]), `cell ${index} drift`).toBeLessThanOrEqual(DRIFT_TOLERANCE);
    }
  });
}
