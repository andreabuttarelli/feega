import { expect, test, type Page } from '@playwright/test';

const DESKTOP_WIDTH = 1440;
const MOBILE_WIDTH = 390;
const STAGES = ['.review-box .stage', '.views-box .stage'];
const EDGE_OFFSET = 3;
const CHANNEL_TOLERANCE = 2;
const SETTLE_MS = 1_200;

const edgePixel = async (page: Page, selector: string, width: number) => {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await page.locator('#ux .row.bottom').scrollIntoViewIfNeeded();
  await page.waitForTimeout(SETTLE_MS);
  const shot = await page.locator(selector).screenshot();

  return page.evaluate(
    async ({ base64, offset }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${base64}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);

      return Array.from(context.getImageData(offset, image.height >> 1, 1, 1).data).slice(0, 3);
    },
    { base64: shot.toString('base64'), offset: EDGE_OFFSET }
  );
};

for (const selector of STAGES) {
  test(`${selector} grey matches between desktop and mobile`, async ({ page }) => {
    const desktop = await edgePixel(page, selector, DESKTOP_WIDTH);
    const mobile = await edgePixel(page, selector, MOBILE_WIDTH);

    for (const [channel, value] of desktop.entries()) {
      expect(Math.abs(mobile[channel] - value), `channel ${channel}`).toBeLessThanOrEqual(CHANNEL_TOLERANCE);
    }
  });
}
