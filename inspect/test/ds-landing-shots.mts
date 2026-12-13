import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/page-hub');
const SOURCE = fileURLToPath(new URL('../../landing', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 4000;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'landing-ds-'));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=design-system-mode]').click();
await page.waitForTimeout(SETTLE_MS);
console.log('cards', await page.locator('[data-testid=design-card]').count());
await page.screenshot({ path: join(SHOTS, process.env.SHOT_NAME ?? '16-design-system.png') });
process.exit(0);
