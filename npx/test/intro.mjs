const ONBOARDING_MS = 10_000;
const SIGN_IN_WAIT_MS = { darwin: 8000 };

const SKIP_RETRY_MS = 100;

export async function skipOnboarding(page) {
  while ((await page.getByRole('alertdialog').count()) > 0) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(SKIP_RETRY_MS);
  }
}

export async function dismissIntro(page) {
  await page.getByRole('alertdialog').waitFor({ timeout: ONBOARDING_MS }).then(() => skipOnboarding(page), () => undefined);
  await page.getByRole('alertdialog').waitFor({ state: 'detached' });

  const signInMs = SIGN_IN_WAIT_MS[process.platform] ?? 0;
  if (signInMs === 0) {
    return;
  }
  await page.getByTestId('sign-in-skip').waitFor({ timeout: signInMs }).then(() => page.getByTestId('sign-in-skip').click(), () => undefined);
  await page.getByTestId('sign-in-dialog').waitFor({ state: 'detached' });
}

const DESIGN_POLL_MS = 500;
const DESIGN_WAIT_MS = 120_000;

export async function openDesign(page) {
  const mode = page.getByTestId('design-mode');
  const end = Date.now() + DESIGN_WAIT_MS;
  while (Date.now() < end) {
    if ((await mode.count()) > 0 && (await mode.getAttribute('aria-checked')) !== 'true') {
      await mode.evaluate((button) => button.click());
    }
    if ((await page.getByTestId('page-back').count()) > 0 && (await page.locator('[data-testid=pages-canvas] iframe[data-ready=true]').count()) > 0) {
      return;
    }
    await page.waitForTimeout(DESIGN_POLL_MS);
  }
}
