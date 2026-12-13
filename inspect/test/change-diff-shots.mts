import { cpSync, mkdirSync, mkdtempSync, appendFileSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/page-hub');
const LANDING = fileURLToPath(new URL('../../landing/src', import.meta.url));
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 3000;
const SHARED = '#benefits';
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'change-diff-'));
cpSync(SOURCE, root, { recursive: true });
cpSync(join(LANDING, 'lib'), join(root, 'src/lib/landing'), { recursive: true });
cpSync(join(LANDING, 'routes'), join(root, 'src/lib/landing-routes'), { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
for (const page of ['about', 'blog/[slug]']) {
  appendFileSync(join(root, `src/routes/${page}/+page.svelte`), "\n<script>\n  import Benefits from '$lib/Benefits.svelte';\n</script>\n<Benefits />\n");
}

const { page, pickAt, close } = await openPanel(root, DARK);
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(SETTLE_MS);

await pickAt(SHARED);
await page.waitForTimeout(SETTLE_MS);
console.log('impact', await page.locator('[data-testid=impact]').innerText());
await page.screenshot({ path: join(SHOTS, '27-blast.png') });

const field = page.locator('[data-row="padding"] input, [data-field*=padding] input').first();
await field.waitFor({ timeout: 5000 });
await field.fill('32');
await field.press('Enter');
await page.waitForTimeout(2000);

await page.locator('[data-testid=changes-mode]').click();
await page.waitForTimeout(500);
await page.locator('[data-testid=change-stat]').first().click();
await page.locator('[data-testid=blast-badge]').first().click();
await page.waitForTimeout(500);
console.log('row', await page.locator('.row').first().innerText());
await page.screenshot({ path: join(SHOTS, '27-change-diff.png') });
await close();
process.exit(0);
