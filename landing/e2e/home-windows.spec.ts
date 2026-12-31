import { expect, test } from '@playwright/test';

const WINDOWS = 6;
const SCREENS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 }
];

for (const viewport of SCREENS) {
  test(`every editor window on the homepage is drawn at ${viewport.width}px`, async ({ page }) => {
    const crashes: string[] = [];
    page.on('pageerror', (error) => crashes.push(error.message));
    await page.setViewportSize(viewport);

    await page.goto('/');

    const windows = page.getByTestId('chat-shell');
    await expect(async () => {
      await page.mouse.wheel(0, viewport.height / 2);
      expect(await windows.count()).toBe(WINDOWS);
    }).toPass({ timeout: 30_000, intervals: [250] });

    const pages = windows.locator('.chat-page');
    expect(await pages.count()).toBe(WINDOWS);
    await expect.poll(() => pages.evaluateAll((all) => all.map((one) => getComputedStyle(one).opacity))).toEqual(Array(WINDOWS).fill('1'));
    expect(crashes).toEqual([]);
  });
}
