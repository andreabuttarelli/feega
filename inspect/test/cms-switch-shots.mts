import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/cms-site', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const COPIED = ['index.html', 'style.css', 'feega.content.json', 'assets', 'package.json', 'vite.config.js'];
const FROM = ['design', 'flows', 'agents', 'personas', 'design-system', 'changes'];
const WIDTH = Number(process.env.WIDTH ?? 1440);
const HEIGHT = 900;
const SETTLE_MS = 1500;
const MIN_FORM_WIDTH = 400;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'cms-switch-'));
  COPIED.forEach((name) => cpSync(join(SOURCE, name), join(root, name), { recursive: true }));
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Agency');
  git('config', 'user.email', 'agency@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const panel = await openPanel(prepared(), DARK);
const { page } = panel;
await page.setViewportSize({ width: WIDTH, height: HEIGHT });
await page.waitForTimeout(SETTLE_MS);

const SAMPLE = `(() => {
  const box = (sel) => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r ? [Math.round(r.x), Math.round(r.width), Math.round(r.height)] : null; };
  return { main: box('[data-testid=cms-main]'), left: box('[data-testid=collections-bar]'), view: box('main > .view'), frame: box('[data-testid=app-frame]'), cols: getComputedStyle(document.querySelector('main')).gridTemplateColumns };
})()`;
const sample = () => page.evaluate(SAMPLE);

async function inCms(label: string) {
  const first = await sample();
  await page.waitForTimeout(SETTLE_MS);
  const settled = await sample();
  assert.equal(first.cols, settled.cols, `${label}: columns jump straight to the final layout`);
  await page.screenshot({ path: join(SHOTS, `${label}.png`) });
  const main = await page.locator('[data-testid=cms-main]').boundingBox();
  const left = await page.locator('[data-testid=collections-bar]').boundingBox();
  const form = await page.locator('[data-testid=page-form]').boundingBox();
  const cols = await page.locator('main').first().evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  assert.ok(main && main.width >= MIN_FORM_WIDTH && main.height > HEIGHT / 2, `${label}: cms main sized ${JSON.stringify(main)}`);
  assert.ok(left && left.width > 100, `${label}: collections bar visible`);
  assert.ok(form && form.width > 200, `${label}: form visible`);
}

const failures: string[] = [];
for (const from of FROM) {
  try {
    await page.locator(`[data-mode=${from}]`).first().click();
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: join(SHOTS, `from-${from}.png`) });
        await page.locator('[data-mode=cms]').first().click();
    await inCms(`${from}-to-cms`);
    await page.locator('[data-mode=design]').first().click();
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: join(SHOTS, `cms-to-design-after-${from}.png`) });
  } catch (error) {
    failures.push(`${from}: ${(error as Error).message}`);
  }
}
failures.forEach((f) => console.log('FAIL', f));
await panel.close();
process.exit(failures.length ? 1 : 0);
