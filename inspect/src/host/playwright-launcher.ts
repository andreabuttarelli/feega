import { chromium } from 'playwright-core';
import type { BrowserTarget, Launcher } from './external-shot';

const LAUNCH_TIMEOUT_MS = 20000;

export const playwrightLauncher: Launcher = async (target: BrowserTarget) => {
  const browser = await chromium.launch({ ...target, headless: true, timeout: LAUNCH_TIMEOUT_MS });

  return {
    newContext: ({ width, height }) => browser.newContext({ viewport: { width, height }, acceptDownloads: false, serviceWorkers: 'block' }),
    close: () => browser.close()
  };
};
