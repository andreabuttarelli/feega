import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ClassFamily, LiveProp } from '@feega/live-edit/live-fields';
import { openPanel, pageMenu } from './harness.mts';

const FIXTURE = process.env.FIXTURE ?? 'next-variants';
const PAGE = process.env.PAGE ?? 'app/page.jsx';
const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/variants');
const OLD_TITLE = 'Plan your launch in an afternoon';
const NEW_TITLE = 'Plan it in minutes';
const PREFIX = `14-${FIXTURE}`;
mkdirSync(SHOTS, { recursive: true });

const fixtures = fileURLToPath(new URL('./fixtures/', import.meta.url));
const ROOT = join(fixtures, `.e2e-${FIXTURE}-${process.pid}`);
cpSync(join(fixtures, FIXTURE), ROOT, { recursive: true });

const panel = await openPanel(ROOT);
const { page } = panel;
page.setDefaultTimeout(Number(process.env.WAIT ?? 240_000));
const step = (name: string) => console.log('step', name, Math.round(process.uptime()), 's');
const file = () => readFileSync(join(ROOT, PAGE), 'utf8');
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${PREFIX}-${name}.png`) });
const frameSrc = async () => (await page.locator('[data-testid=app-frame]').getAttribute('src')) ?? '';
const html = async (url: string) => (await fetch(url)).text();
const rss = () => process.memoryUsage().rss;

try {
  await panel.frame.locator('h1').waitFor();
  await shot('1-base');
  const baseSrc = await frameSrc();
  const within = <T,>(work: Promise<T>, ms: number, what: string) => Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error(`timeout: ${what}`)), ms))]);
  await page.waitForTimeout(2500);
  console.log('base pick', JSON.stringify((await within(panel.pickAt('h1'), 20_000, 'base pick'))?.source));

  step('new variant');
  const started = Date.now();
  await pageMenu(page, 'variant-switch');
  await page.locator('[data-testid=variant-new]').click();
  await page.locator('[data-testid=page-more].customised').waitFor();
  console.log('variant server ready after', Date.now() - started, 'ms');
  await panel.frame.locator('h1').waitFor();
  await page.waitForTimeout(2500);
  await shot('2-editing-variant-a');
  await page.locator('[data-testid=page-more]').click();
  await page.locator('[data-testid=variant-switch]').waitFor();
  assert.match(await page.locator('[data-testid=variant-current]').innerText(), /Variant A/);
  await page.keyboard.press('Escape');
  const variantSrc = await frameSrc();
  assert.notEqual(variantSrc, baseSrc);

  step('edit h1');
  const pick = await panel.pickAt('h1');
  const out = await panel.edits.edit({ at: `${pick!.source.file}:${pick!.source.line}:${pick!.source.col}`, prop: LiveProp.Text, family: ClassFamily.Text, value: NEW_TITLE, was: OLD_TITLE });
  assert.ok(out.ok, JSON.stringify(out));
  assert.match(file(), new RegExp(OLD_TITLE));
  assert.doesNotMatch(file(), new RegExp(NEW_TITLE));

  await panel.frame.getByText(NEW_TITLE).first().waitFor();
  assert.match(await html(variantSrc), new RegExp(NEW_TITLE));
  assert.match(await html(baseSrc), new RegExp(OLD_TITLE));
  assert.doesNotMatch(await html(baseSrc), new RegExp(NEW_TITLE));
  await shot('3-variant-edited');

  step('back to base');
  await pageMenu(page, 'variant-switch');
  await page.locator('[data-testid=variant-item][data-variant=base]').click();
  await page.waitForFunction(() => !document.querySelector('[data-testid=page-more].customised'));
  await panel.frame.getByText(OLD_TITLE).first().waitFor();
  assert.match(file(), new RegExp(OLD_TITLE));
  await shot('4-base-unchanged');

  step('switch to A');
  await pageMenu(page, 'variant-switch');
  await page.locator('[data-testid=variant-item]').nth(1).click();
  await page.locator('[data-testid=page-more].customised').waitFor();
  await panel.frame.getByText(NEW_TITLE).first().waitFor();
  await shot('5-back-on-a');

  step('share');
  await pageMenu(page, 'variant-switch');
  await page.locator('[data-testid=variant-share]').first().click();
  await pageMenu(page, 'variant-switch');
  await page.locator('[data-testid=variant-shared-icon]').waitFor();
  await shot('6-shared');
  await page.keyboard.press('Escape');

  step('apply');
  await pageMenu(page, 'variant-switch');
  await page.locator('[data-testid=variant-apply]').click();
  await page.waitForFunction(() => !document.querySelector('[data-testid=page-more].customised'), undefined, { timeout: 60_000 });
  assert.match(file(), new RegExp(NEW_TITLE));
  assert.doesNotMatch(file(), new RegExp(OLD_TITLE));
  await panel.frame.getByText(NEW_TITLE).first().waitFor();
  assert.match(await html(baseSrc), new RegExp(NEW_TITLE));
  await shot('7-after-apply');

  console.log('rss of the test process', Math.round(rss() / 1e6), 'MB');
  console.log(`variants ${FIXTURE}: ok`);
} catch (error) {
  console.log('FAILED', error);
  await shot('failed').catch(() => undefined);
  process.exitCode = 1;
} finally {
  await panel.close().catch(() => undefined);
  rmSync(ROOT, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(process.exitCode ?? 0);
