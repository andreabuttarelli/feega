process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { openDesign, skipOnboarding } from '../../npx/test/intro.mjs';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../../inspect/src/host/proposals/proposal.ts';
import { saveProposal } from '../../inspect/src/host/proposals/proposal-store.ts';
import { isEditorUrl } from './editor-url.ts';

const electronPath: string = createRequire(import.meta.url)('electron');
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? here('../../proposals-merge-shots');
const FIXTURE_MODULES = here('../../inspect/test/fixtures/node_modules');
const BASE = '/private/tmp/fpm';
const CSS = 'src/App.module.css';
mkdirSync(SHOTS, { recursive: true });

rmSync(BASE, { recursive: true, force: true });
const userData = join(BASE, 'user');
const root = join(BASE, 'site');
mkdirSync(userData, { recursive: true });
cpSync(here('../../inspect/test/fixtures/react-css'), root, { recursive: true });
symlinkSync(FIXTURE_MODULES, join(root, 'node_modules'));
writeFileSync(join(root, 'src/App.jsx'), readFileSync(join(root, 'src/App.jsx'), 'utf8').replace("import { ArrowRight } from 'lucide-react';", 'const ArrowRight = () => null;'));

const start = readFileSync(join(root, CSS), 'utf8');
const only = (text: string, from: string, to: string) => {
  assert.ok(text.includes(from), `fixture lacks ${from}`);

  return text.replace(from, to);
};
const bolder = (text: string) => only(text, 'font-size: 48px;\n  font-weight: 500;', 'font-size: 72px;\n  font-weight: 800;');
const softer = (text: string) => only(text, 'border-radius: 8px;\n  background: #f8fafc;', 'border-radius: 24px;\n  background: #fff7ed;');
const quieter = (text: string) => only(text, 'font-size: 14px;\n  color: #64748b;\n}\n\n.topics', 'font-size: 12px;\n  color: #94a3b8;\n}\n\n.topics');
const smaller = (text: string) => only(text, 'font-size: 48px;\n  font-weight: 500;', 'font-size: 28px;\n  font-weight: 500;');

const offers: [string, string, (t: string) => string, number][] = [
  ['p1', 'Bigger, bolder headline', bolder, 1],
  ['p2', 'Softer cards', softer, 2],
  ['p3', 'Quieter footer', quieter, 3],
  ['p4', 'Smaller headline', smaller, 4]
];

writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [root], skipped: true }));
const app = await _electron.launch({
  executablePath: electronPath,
  args: [here('..'), `--user-data-dir=${userData}`, root],
  env: { ...process.env, FEEGA_RUNS_DIR: '/private/tmp/fpm/r', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', PATH: `${dirname(process.execPath)}:${process.env.PATH}` }
});
console.log('electron pid', app.process().pid);
let current: Page | null = null;
const until = async (what: string, check: () => Promise<boolean>, ms = 60_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check().catch(() => false)) {
      return;
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  await current?.screenshot({ path: join(SHOTS, `timeout-${what.replace(/\W+/g, '-')}.png`) }).catch(() => undefined);
  throw new Error(`timed out waiting for ${what}`);
};

const cssNow = () => readFileSync(join(root, CSS), 'utf8');

try {
  await app.firstWindow();
  let editor: Page | null = null;
  await until('the editor view', async () => {
    editor = app.context().pages().find((each) => isEditorUrl(each.url())) ?? null;

    return editor !== null;
  }, 120_000);
  const page = editor!;
  current = page;
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.focus()));
  await page.bringToFront();
  await page.waitForTimeout(6000);
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 120_000 });
  await openDesign(page);
  await skipOnboarding(page);

  for (const [id, line, change, tick] of offers) {
    const made = await createVariant(root, { name: line, routes: ['/'] });
    await writeOverride(root, made.id, CSS, change(start));
    await saveProposal(root, { id, agent: 'Designer', project: 'site', route: '/', line, variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: `2026-12-22T10:00:0${tick}.000Z` });
  }

  const shot = async (name: string, ms = 800) => {
    await page.waitForTimeout(ms);
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  };
  const dismiss = page.locator('[data-testid=agent-import-ask-later]');
  (await dismiss.count()) > 0 && (await dismiss.click().catch(() => undefined));

  await page.locator('[data-testid=rail-swipe]').click();
  await page.locator('[data-testid=review-card].front').waitFor({ timeout: 60_000 });
  await until('four cards', async () => (await page.locator('[data-testid=review-count]').innerText().catch(() => '')) === '4 left', 60_000);

  const style = (frame: string, selector: string, prop: string) => page.frameLocator(`[data-testid=${frame}]`).locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop);
  const title = (frame: string) => style(frame, 'h1', 'font-size');
  const radius = (frame: string) => style(frame, 'article', 'border-radius');
  const settle = async (id: string, expected: (t: string) => boolean) => {
    await page.locator('[data-testid=review-accept]').click();
    await until(`${id} written to the file`, async () => expected(cssNow()), 60_000);
  };
  const front = async (line: string) => until(`card ${line}`, async () => ((await page.locator('[data-testid=review-line]').first().innerText().catch(() => '')) ?? '').includes(line), 30_000);

  await front('Bigger, bolder headline');
  await until('after frame', async () => (await title('review-after').catch(() => '')) === '72px');
  assert.equal(await title('review-before'), '48px');
  await shot('01-first-card');
  await settle('p1', (t) => t.includes('font-size: 72px'));
  console.log('STEP 1 accepted: headline 72px in the file');

  await front('Softer cards');
  await until('before frame shows the accepted headline', async () => (await title('review-before').catch(() => '')) === '72px', 60_000);
  await until('after frame carries both', async () => (await title('review-after').catch(() => '')) === '72px' && (await radius('review-after').catch(() => '')) === '24px', 60_000);
  assert.equal(await radius('review-before'), '8px');
  await shot('02-second-card');
  console.log('STEP 2 card: before title', await title('review-before'), 'after title', await title('review-after'), 'after radius', await radius('review-after'), 'files/lines', await page.locator('[data-testid=review-files]').innerText());
  await settle('p2', (t) => t.includes('border-radius: 24px') && t.includes('font-size: 72px'));

  await front('Quieter footer');
  await until('third after frame carries all three', async () => (await title('review-after').catch(() => '')) === '72px' && (await radius('review-after').catch(() => '')) === '24px' && (await style('review-after', 'footer', 'font-size').catch(() => '')) === '12px', 60_000);
  await shot('03-third-card');
  await settle('p3', (t) => t.includes('font-size: 12px') && t.includes('border-radius: 24px') && t.includes('font-size: 72px'));
  const all = cssNow();
  assert.ok(all.includes('font-size: 72px') && all.includes('font-weight: 800') && all.includes('border-radius: 24px') && all.includes('font-size: 12px'), 'all three changes are in the file');
  console.log('STEP 3 all three accepted, file holds every change');

  await front('Smaller headline');
  await page.locator('[data-testid=review-stale]').waitFor({ timeout: 30_000 });
  assert.equal(await page.locator('[data-testid=review-accept]').count(), 0, 'Apply is not offered on a stale card');
  assert.equal(await page.locator('[data-testid=review-after]').count(), 0, 'the outdated After picture is not shown');
  console.log('STEP 4 stale card:', await page.locator('[data-testid=review-stale]').innerText());
  await shot('04-stale-card');
  await page.locator('[data-testid=review-discard]').click();
  await page.waitForTimeout(1500);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const undo = async () => {
    await page.locator('[data-testid=pages-canvas]').click({ position: { x: 5, y: 5 }, timeout: 5000 }).catch(() => undefined);
    await page.keyboard.press('Meta+z');
  };
  await undo();
  await until('third accept undone', async () => !cssNow().includes('font-size: 12px'), 30_000).catch(() => undefined);
  console.log('after undo 1, footer 12px gone:', !cssNow().includes('font-size: 12px'), 'radius kept:', cssNow().includes('border-radius: 24px'));
  await undo();
  await until('second accept undone', async () => !cssNow().includes('border-radius: 24px'), 30_000).catch(() => undefined);
  const final = cssNow();
  console.log('after undo 2, radius gone:', !final.includes('border-radius: 24px'), 'headline kept:', final.includes('font-size: 72px'));
  await shot('05-after-undo');
  assert.ok(!final.includes('border-radius: 24px') && final.includes('font-size: 72px') && final.includes('font-weight: 800'), 'undo of the second accept keeps the first');
  assert.ok(final.includes('border-radius: 8px'), 'undo of the second accept restores the card as it was');
  console.log('RESULT ok');
} catch (error) {
  console.log('RESULT failed:', error);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
