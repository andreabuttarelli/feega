import { expect, test, type Page } from '@playwright/test';

const DESKTOP_WIDTH = 1440;
const MOBILE_WIDTH = 390;
const STAGES = ['.review-box .stage', '.views-box .stage'];
const EDGE_OFFSET = 3;
const CHANNEL_TOLERANCE = 2;
const SETTLE_MS = 1_200;
const MOBILE_LIFT_MAX = 24;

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

const MOCKS = ['.hero-band .window', '.review-box .card', '.views-box .window'];
const NO_BLUR = /^(none|rgba?\([^)]*\) 0px 0px 0px 1px)$/;

for (const selector of MOCKS) {
  test(`${selector} casts no darkening shadow on mobile`, async ({ page }) => {
    await page.setViewportSize({ width: MOBILE_WIDTH, height: 900 });
    await page.goto('/');
    const shadow = await page.locator(selector).first().evaluate((element) => getComputedStyle(element).boxShadow);

    expect(shadow).toMatch(NO_BLUR);
  });
}

for (const selector of STAGES) {
  test(`${selector} grey on mobile is at least as light as desktop`, async ({ page }) => {
    const desktop = await edgePixel(page, selector, DESKTOP_WIDTH);
    const mobile = await edgePixel(page, selector, MOBILE_WIDTH);

    for (const [channel, value] of desktop.entries()) {
      expect(mobile[channel] - value, `channel ${channel}`).toBeGreaterThanOrEqual(0);
      expect(mobile[channel] - value, `channel ${channel}`).toBeLessThanOrEqual(MOBILE_LIFT_MAX);
    }
  });
}

test('hero panels are lighter on mobile than on desktop', async ({ page }) => {
  const background = async (width: number) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');

    return page.locator('.hero-band .panel.art').evaluate((element) => getComputedStyle(element).backgroundColor);
  };

  const [desktop, mobile] = [await background(DESKTOP_WIDTH), await background(MOBILE_WIDTH)];

  expect(mobile).not.toBe(desktop);
  expect(mobile).toBe('rgb(30, 30, 30)');
});
