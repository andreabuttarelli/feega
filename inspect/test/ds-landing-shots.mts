import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/page-hub');
const LANDING = fileURLToPath(new URL('../../landing/src', import.meta.url));
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 4000;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'landing-ds-'));
cpSync(SOURCE, root, { recursive: true });
cpSync(join(LANDING, 'lib'), join(root, 'src/lib/landing'), { recursive: true });
cpSync(join(LANDING, 'routes'), join(root, 'src/lib/landing-routes'), { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));

const { page } = await openPanel(root, DARK);
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=design-system-mode]').click();
await page.waitForTimeout(SETTLE_MS);
console.log('cards', await page.locator('[data-testid=design-card]').count());
await page.screenshot({ path: join(SHOTS, process.env.SHOT_NAME ?? '16-design-system.png') });
const rawColours = page.locator('[data-testid=design-group]', { hasText: 'Raw colours' });
await rawColours.locator('[data-testid=see-more]').click();
await rawColours.scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, process.env.MORE_SHOT_NAME ?? '16-design-system-more.png') });
process.exit(0);
