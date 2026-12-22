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
    if ((await page.locator('[data-testid=pages-canvas] iframe[data-ready=true]').count()) > 0) {
      return;
    }
    await page.waitForTimeout(DESIGN_POLL_MS);
  }
}

const PAGE_FRAME = '[data-testid=pages-canvas] [data-key$="::desktop"] iframe:not([src*="feega-not-found"])';

const POINTER_ACTIONS = ['click', 'dblclick', 'hover'];

const throughHitLayer = (target) =>
  new Proxy(target, {
    get(owner, key) {
      const value = owner[key];
      if (POINTER_ACTIONS.includes(key)) {
        return (options = {}) => value.call(owner, { force: true, ...options });
      }
      if (typeof value !== 'function') {
        return value;
      }

      return (...args) => {
        const result = value.apply(owner, args);

        return result && typeof result === 'object' && 'locator' in result ? throughHitLayer(result) : result;
      };
    }
  });

export const pageFrame = (page) => throughHitLayer(page.frameLocator(PAGE_FRAME));

const PATH_ATTEMPT_MS = 5000;
const PATH_ATTEMPTS = 6;

export async function openPath(page, path) {
  const address = page.getByTestId('address');
  const onCanvas = page.locator(`[data-testid=pages-canvas] [data-key="${path}::desktop"]`);

  const seen = [];
  const cardKeys = () => page.locator('[data-testid=pages-canvas] [data-key]').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-key')));

  for (let attempt = 0; attempt < PATH_ATTEMPTS; attempt += 1) {
    await address.fill(path);
    await address.press('Enter');
    if (await onCanvas.first().waitFor({ timeout: PATH_ATTEMPT_MS }).then(() => true, () => false)) {
      return;
    }
    seen.push(`${await address.inputValue()} [${(await cardKeys()).join(' ')}]`);
  }
  throw new Error(`the canvas never showed ${path}: ${seen.join(' ; ')}`);
}

export async function undo(page) {
  const saved = page.getByTestId('saved-undo');
  if ((await saved.count()) > 0) {
    await saved.first().click();
    return;
  }
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('ControlOrMeta+z');
}
