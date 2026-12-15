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
