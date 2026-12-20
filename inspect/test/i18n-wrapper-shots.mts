import assert from 'node:assert/strict';
import { cpSync, writeFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/svelte-i18n-app', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 4000;
const root = mkdtempSync(join(tmpdir(), 'i18n-wrapper-'));
mkdirSync(SHOTS, { recursive: true });
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const SHOWN = process.env.SHOWN ?? 'it';
for (const file of ['src/hooks.server.ts', 'src/routes/+layout.ts']) {
  writeFileSync(join(root, file), readFileSync(join(root, file), 'utf8').replaceAll("?? 'en'", `?? '${SHOWN}'`));
}

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 2600, height: 1100 });
const canvasFrame = page.locator('[data-testid=canvas-frame][data-key$="::desktop"]');
const frame = canvasFrame.locator('iframe').first().contentFrame();
const wait = (ms: number) => page.waitForTimeout(ms);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `i18n-${name}.png`) });
const catalog = (locale: string) => readFileSync(join(root, `src/lib/i18n/${locale}.json`), 'utf8');
const text = (selector: string) => frame.locator(selector).first().innerText();

async function live() {
  const box = (await canvasFrame.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 4 });
  await wait(2500);
}

async function type(selector: string, value: string) {
  await live();
  const box = (await frame.locator(selector).first().boundingBox())!;
  const frameBox = (await canvasFrame.boundingBox())!;
  await page.mouse.click(box.x + 6, box.y + 6);
  await wait(500);
  await page.mouse.dblclick(box.x + 6, box.y + 6);
  await wait(800);
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Escape');
  await wait(300);
  await page.mouse.click(frameBox.x + 4, frameBox.y + frameBox.height - 4);
  await wait(SETTLE_MS);
}

await wait(SETTLE_MS);
await live();
await shot(`${SHOWN}-01-before`);
const CASES = {
  it: { other: 'en', before: 'Progetta nel tuo codice', title: 'Progetta nel codice', titleKey: '"title": "Progetta nel codice"', typed: 'parti ora', stored: '"cta": "parti Ora"', original: '"cta": "Inizia Ora"' },
  en: { other: 'it', before: 'Design in your codebase', title: 'Design in code', titleKey: '"title": "Design in code"', typed: 'start now', stored: '"cta": "start now"', original: '"cta": "Get Started"' }
} as const;
const run = CASES[SHOWN as 'it' | 'en'];
const english = catalog(run.other);
const italian = catalog(SHOWN);
assert.equal((await text('h1')).trim(), run.before);

await type('h1', run.title);
await shot(`${SHOWN}-02-heading-edited`);
assert.ok(catalog(SHOWN).includes(run.titleKey), 'the shown catalog changed');
assert.equal(catalog(run.other), english, 'the other catalog is untouched');
assert.ok(readFileSync(join(root, 'src/routes/+page.svelte'), 'utf8').includes("{$_('home.title')}"), 'the code is untouched');

await type('a[href="#start"]', run.typed);
await shot(`${SHOWN}-03-lower-around-translation-edited`);
assert.ok(catalog(SHOWN).includes(run.stored), 'the value behind lower() changed');
assert.equal(catalog(run.other), english, 'the other catalog is still untouched');
assert.ok(readFileSync(join(root, 'src/routes/+page.svelte'), 'utf8').includes("lower($_('home.cta'))"), 'the wrapper stayed');

await page.keyboard.press('Meta+z');
await wait(SETTLE_MS);
await shot(`${SHOWN}-04-undo`);
assert.ok(catalog(SHOWN).includes(run.original), 'undo restores the catalog');

await page.keyboard.press('Meta+Shift+z');
await wait(SETTLE_MS);
await shot(`${SHOWN}-05-redo`);
assert.ok(catalog(SHOWN).includes(run.stored), 'redo writes the catalog again');
assert.equal(catalog(run.other), english);
assert.notEqual(catalog(SHOWN), italian);

await panel.close();
process.exit(0);
