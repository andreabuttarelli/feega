import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const OUT = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 12_000;
const target = process.env.TARGET!;
mkdirSync(OUT, { recursive: true });

{
  const root = mkdtempSync(join(tmpdir(), 'startup-view-'));
  cpSync(SITE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));

  const { page } = await openPanel(root, DARK, undefined, undefined, { startupSwitch: target });
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(OUT, `${process.env.PHASE ?? 'after'}-${target}.png`) });

  const checked = await page.locator(`[data-testid=${target}-mode]`).getAttribute('aria-checked');
  assert.equal(checked, 'true', `${target} stays selected after load settles`);
  console.log('ok', target);
}
process.exit(0);
