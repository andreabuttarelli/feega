import { join } from 'node:path';
import type { Launcher } from './external-shot';

const PLAYWRIGHT_BUNDLE = 'playwright/lib/shot.cjs';

export const bundledLauncher =
  (launcherDir: string): Launcher =>
  (target) =>
    (require(join(launcherDir, PLAYWRIGHT_BUNDLE)) as { playwrightLauncher: Launcher }).playwrightLauncher(target);
