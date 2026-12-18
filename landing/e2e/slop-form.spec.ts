import { expect, test, type Page } from '@playwright/test';

const SLOP_PATH = '/tools/ai-slop-checker';
const REPORT_PATH = `${SLOP_PATH}/report`;
const SUBMITTED = 'example.com';

async function holdReportRequests(page: Page): Promise<URL[]> {
  const asked: URL[] = [];
  await page.route(
    (url) => url.pathname.startsWith(REPORT_PATH) && url.searchParams.has('url'),
    (route) => {
      asked.push(new URL(route.request().url()));
    }
  );

  return asked;
}

test('the slop checker sends the typed address to the report', async ({ page }) => {
  await page.goto(SLOP_PATH, { waitUntil: 'networkidle' });
  const asked = await holdReportRequests(page);

  await page.fill('#slop-url', SUBMITTED);
  await page.click('form button.primary');

  await expect.poll(() => asked.length).toBeGreaterThan(0);
  expect(asked[0].searchParams.get('url')).toBe(SUBMITTED);
});

test('the slop checker keeps the typed address while it checks', async ({ page }) => {
  await page.goto(SLOP_PATH, { waitUntil: 'networkidle' });
  await holdReportRequests(page);

  await page.fill('#slop-url', SUBMITTED);
  await page.click('form button.primary');

  await expect(page.locator('form button.primary')).toBeDisabled();
  await expect(page.locator('#slop-url')).toHaveValue(SUBMITTED);
});
