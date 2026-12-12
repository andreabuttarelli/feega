import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ClassFamily, LiveProp } from '@feega/live-edit/live-fields';
import { SharedChoice } from '../src/host/variant-choice.ts';
import { openPanel } from './harness.mts';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';

const ROOT = process.env.INSPECT_APP_ROOT!;
const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/variants');
const OLD_TITLE = 'Plan your launch in an afternoon';
const NEW_TITLE = 'Plan it in minutes';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(ROOT);
const { page } = panel;
page.setDefaultTimeout(30_000);
const step = (name: string) => console.log('step', name);
const file = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const html = async (route: string) => (await fetch(`${panel.url.replace(/\/$/, '')}${route}`)).text();

step('new');
await page.locator('[data-testid=variant-switch]').click();
await page.locator('[data-testid=variant-new]').click();
await page.locator('[data-testid=variant-current]').waitFor();

await panel.frame.locator('h1').waitFor();
await page.waitForTimeout(2500);
step('pick');
const pick = await panel.pickAt('h1');
const out = await panel.edits.edit({ at: `${pick!.source.file}:${pick!.source.line}:${pick!.source.col}`, prop: LiveProp.Text, family: ClassFamily.Text, value: NEW_TITLE, was: OLD_TITLE });
assert.ok(out.ok, JSON.stringify(out));
assert.match(file('src/routes/+page.svelte'), new RegExp(OLD_TITLE));

step('save');
await page.locator('[data-testid=variant-switch]').click();
await page.locator('[data-testid=variant-save-page]').click();
const route = page.locator('[data-testid=variant-page-route]');
await route.waitFor();
assert.equal(await route.inputValue(), '/home-variant-a');
await route.fill('/home-b');
await page.screenshot({ path: join(SHOTS, '11-save-as-page.png') });
await page.locator('[data-testid=variant-page-save]').click();

await page.waitForFunction(() => !document.querySelector('[data-testid=variant-current]'), undefined, { timeout: 20_000 });
await page.waitForTimeout(1500);
assert.ok(existsSync(join(ROOT, 'src/routes/home-b/+page.svelte')));
assert.match(await html('/home-b'), new RegExp(NEW_TITLE));
const home = await html('/');
assert.match(home, new RegExp(OLD_TITLE));
assert.doesNotMatch(home, new RegExp(NEW_TITLE));
assert.match(file('src/routes/+page.svelte'), new RegExp(OLD_TITLE));
assert.ok(page.url());
assert.match(await page.locator('[data-testid=app-frame]').getAttribute('src') ?? '', /home-b/);
const saves = panel.edits.history().filter((entry) => entry.prop === 'page');
assert.equal(saves.length, 1);
assert.equal(saves[0].value, '/home-b');
await page.screenshot({ path: join(SHOTS, '12-after-save-as-page.png') });

const benefits = file('src/lib/Benefits.svelte');
const made = await createVariant(ROOT, { name: 'Variant C', routes: ['/'] });
await writeOverride(ROOT, made.id, 'src/routes/+page.svelte', file('src/routes/+page.svelte').replace(OLD_TITLE, 'Copy case'));
await writeOverride(ROOT, made.id, 'src/lib/Benefits.svelte', `${benefits}\n<p id="copied-benefits">only on the new page</p>\n`);
const saved = await panel.variants.toPage(made.id, '/home-c', SharedChoice.Copy);
assert.deepEqual(saved, { ok: true, route: '/home-c' });
await page.waitForTimeout(1500);
assert.ok(existsSync(join(ROOT, 'src/lib/BenefitsVariantC.svelte')));
assert.match(file('src/routes/home-c/+page.svelte'), /\$lib\/BenefitsVariantC\.svelte/);
assert.match(await html('/home-c'), /only on the new page/);
assert.doesNotMatch(await html('/'), /only on the new page/);
assert.equal(file('src/lib/Benefits.svelte'), benefits);

console.log('variant to page: ok');
await panel.close();
process.exit(0);
