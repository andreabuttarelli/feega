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
const SETTLE_MS = 1200;
const MIN_MAIN_WIDTH = 400;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'cms-modes-'));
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

const CMS_ONLY = ['cms-main', 'collections-bar', 'page-form'];
const NOT_CMS = ['personas-main', 'personas-panel', 'personas-title', 'persona-editor', 'design-system-main', 'flows-topbar', 'pages-canvas', 'layers'];

const panel = await openPanel(prepared(), DARK);
const { page } = panel;
await page.setViewportSize({ width: Number(process.env.WIDTH ?? 1440), height: 900 });
await page.waitForTimeout(SETTLE_MS);

const PERSONAS = ['mia', 'leo'].map((slug) => ({ slug, name: slug, role: 'Founder', companyType: 'Agency', goals: 'Ship', frustrations: 'Handoffs', techSavvy: 4, device: 'desktop', patience: 2, priceSensitivity: 5, wouldPay: '20', notes: 'Notes' }));
await page.evaluate((personas) => window.postMessage({ kind: 'personas', personas, unreadable: [] }, '*'), PERSONAS);

const shown = (id: string) =>
  page.evaluate((testid) => {
    const el = document.querySelector(`[data-testid=${testid}]`);
    if (!el) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden';
  }, id);

const click = async (mode: string) => {
  await page.locator(`[data-mode=${mode}]`).first().click();
  await page.waitForTimeout(SETTLE_MS);
};

async function expectCms(label: string) {
  await page.screenshot({ path: join(SHOTS, `${label}.png`) });
  for (const id of CMS_ONLY) {
    assert.ok(await shown(id), `${label}: ${id} visible`);
  }
  const main = await page.locator('[data-testid=cms-main]').boundingBox();
  assert.ok(main && main.width >= MIN_MAIN_WIDTH, `${label}: cms main width ${main?.width}`);
  for (const id of NOT_CMS) {
    assert.ok(!(await shown(id)), `${label}: ${id} hidden in cms`);
  }
  const frame = await page.locator('[data-testid=app-frame]').boundingBox();
  assert.ok(!frame || frame.width === 0 || frame.x >= main.x + main.width - 1, `${label}: webview ${JSON.stringify(frame)} overlaps cms main ${JSON.stringify(main)}`);
}

async function expectGone(label: string) {
  for (const id of CMS_ONLY) {
    assert.ok(!(await shown(id)), `${label}: ${id} hidden outside cms`);
  }
}

const SEQUENCES: Record<string, string[]> = {
  'personas-cms': ['personas', 'cms'],
  'ds-cms': ['design-system', 'cms'],
  'flows-cms': ['flows', 'cms'],
  'changes-cms': ['changes', 'cms'],
  'design-cms': ['cms'],
  'cms-flows-cms': ['cms', 'flows', 'cms'],
  'cms-personas-cms': ['cms', 'personas', 'cms'],
  'cms-design-cms': ['cms', 'design', 'cms'],
  'cms-ds-cms': ['cms', 'design-system', 'cms'],
  'cms-changes-cms': ['cms', 'changes', 'cms'],
  'cms-collection-flows-cms': ['cms', 'collection', 'flows', 'cms'],
  'rapid': ['cms', 'personas', 'cms', 'flows', 'cms', 'personas', 'design', 'cms']
};

async function flowsKeyLeavesCms() {
  await click('design');
  await click('cms');
  await page.keyboard.press('g');
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(SHOTS, 'cms-g-flows.png') });
  assert.equal(await page.locator('[data-mode=flows]').first().getAttribute('aria-checked'), 'true', 'g: rail shows Flows');
  await expectGone('cms-g-flows');
  assert.ok(await shown('flows-topbar'), 'g: flows top bar visible');
  await page.keyboard.press('g');
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(SHOTS, 'cms-g-g.png') });
  assert.equal(await page.locator('[data-mode=cms]').first().getAttribute('aria-checked'), 'false', 'g g: leaving Flows does not fall back into CMS');
  assert.equal(await page.locator('[data-mode=design]').first().getAttribute('aria-checked'), 'true', 'g g: back in Design');
  await expectGone('cms-g-g');
}

const STACKED_DIVIDERS = `(() => {
  const bar = document.querySelector('[data-testid=toolbar]');
  const edge = bar ? bar.getBoundingClientRect() : null;
  if (!edge || edge.height === 0) {
    return [];
  }
  return [...document.querySelectorAll('main > *')]
    .filter((el) => el !== bar && getComputedStyle(el).display !== 'none')
    .filter((el) => Math.abs(el.getBoundingClientRect().top - edge.bottom) <= 1 && parseFloat(getComputedStyle(el).borderTopWidth) > 0)
    .map((el) => el.className || el.tagName);
})()`;

async function oneDivider(mode: string) {
  await click(mode);
  const stacked = await page.evaluate(STACKED_DIVIDERS);
  assert.deepEqual(stacked, [], `${mode}: a second border under the top bar`);
}

const failures: string[] = [];
for (const mode of ['design', 'design-system', 'flows', 'cms', 'personas', 'changes']) {
  try {
    await oneDivider(mode);
  } catch (error) {
    failures.push(`divider ${mode}: ${(error as Error).message}`);
  }
}
try {
  await flowsKeyLeavesCms();
} catch (error) {
  failures.push(`cms-g-g: ${(error as Error).message}`);
}
for (const [name, steps] of Object.entries(SEQUENCES)) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) {
    continue;
  }
  try {
    await click('design');
    for (const [i, step] of steps.entries()) {
      const label = `${name}-${i}-${step}`;
      if (name === 'rapid') {
        await page.locator(`[data-mode=${step}]`).first().click();
        await page.waitForTimeout(40);
        if (i === steps.length - 1) {
          await page.waitForTimeout(SETTLE_MS);
        }
      } else if (step === 'collection') {
        const set = page.locator('[data-testid=collections-bar] button').nth(1);
        await set.click();
        await page.waitForTimeout(SETTLE_MS);
        continue;
      } else {
        await click(step);
        if (step === 'personas') {
          await page.locator('[data-testid=persona-card]').first().click();
          await page.waitForTimeout(300);
        }
      }
      if (step === 'cms' && (name !== 'rapid' || i === steps.length - 1)) {
        await expectCms(label);
      } else if (name !== 'rapid') {
        await page.screenshot({ path: join(SHOTS, `${label}.png`) });
        await expectGone(label);
      }
    }
  } catch (error) {
    failures.push(`${name}: ${(error as Error).message}`);
  }
}
failures.forEach((f) => console.log('FAIL', f));
console.log(failures.length ? `${failures.length} failed` : 'all passed');
await panel.close();
process.exit(failures.length ? 1 : 0);
