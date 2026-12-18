import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SWITCHES = ['design', 'flows', 'design'];
const SETTLE_MS = 6000;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'switch-shots-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const run = (...args: string[]) => execFileSync('git', args, { cwd: root });
  run('init', '-q', '-b', 'main');
  run('config', 'user.name', 'Shots');
  run('config', 'user.email', 'shots@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  run('add', '-A');
  run('commit', '-q', '-m', 'Site');
  return root;
}

const panel = await openPanel(prepared(), DARK, undefined, undefined, { opensOnFlows: true });
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.locator('[data-testid=page-row]').first().waitFor({ timeout: 120_000 });
await page.waitForTimeout(SETTLE_MS);

await page.locator('[data-testid=page-folder]', { hasText: 'blog' }).click();
await page.locator('[data-testid=page-row]', { hasText: 'slug' }).click();
await page.waitForTimeout(1500);
await page.locator('[data-testid=flows-mode]').click();
await page.waitForTimeout(1500);

let failed = false;
for (const [i, mode] of SWITCHES.entries()) {
  await page.locator(`[data-testid=${mode}-mode]`).click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(SHOTS, `${i + 1}-${mode}.png`) });
  const on = await page.locator(`[data-testid=${mode}-mode]`).getAttribute('aria-checked');
  console.log(i + 1, mode, 'aria-checked', on);
  failed ||= on !== 'true';
}
process.exit(failed ? 1 : 0);
