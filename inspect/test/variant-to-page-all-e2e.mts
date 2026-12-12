import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DynamicChoice, SharedChoice } from '../src/host/variant-choice.ts';
import { openPanel } from './harness.mts';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';

enum Scenario {
  SvelteKitDynamic = 'sveltekit-dynamic',
  ReactRouter = 'react-router',
  NextApp = 'next-app'
}

const ROOT = process.env.INSPECT_APP_ROOT!;
const SCENARIO = process.env.SCENARIO as Scenario;
const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/variants');
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const file = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const write = (path: string, text: string) => writeFileSync(join(ROOT, path), text);

const panel = await openPanel(ROOT);
const { page } = panel;
page.setDefaultTimeout(30_000);
const base = panel.url.replace(/\/$/, '');
const html = async (route: string) => (await fetch(`${base}${route}`)).text();
const waitFor = async (route: string, pattern: RegExp) => {
  for (let tries = 0; tries < 40; tries++) {
    if (pattern.test(await html(route).catch(() => ''))) {
      return;
    }
    await page.waitForTimeout(500);
  }
  assert.match(await html(route), pattern);
};
const refresh = async () => {
  await page.evaluate(() => (window as unknown as { toHost: (m: unknown) => void }).toHost({ kind: 'page-variants-list' }));
  await page.waitForTimeout(500);
};
const shot = async (name: string) => page.screenshot({ path: join(SHOTS, name) });

async function openSave(id: string) {
  await refresh();
  await page.locator('[data-testid=variant-switch]').click();
  await page.locator(`[data-testid=variant-item][data-variant="${id}"]`).click();
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('[data-testid=variant-switch]').click();
  await page.locator('[data-testid=variant-save-page]').click();
  await page.locator('[data-testid=variant-page-route]').waitFor();
}

async function sveltekitDynamic() {
  const post = (word: string) => `<script>\n  import { page } from '$app/state';\n</script>\n<main>\n  <h1>${word}: {page.params.slug}</h1>\n</main>\n`;
  write('src/routes/blog/[slug]/+page.svelte', post('Post'));
  const first = await createVariant(ROOT, { name: 'Variant A', routes: ['/blog/primo-post'] });
  await writeOverride(ROOT, first.id, 'src/routes/blog/[slug]/+page.svelte', post('Variant route'));
  await openSave(first.id);
  assert.equal(await page.locator('[data-testid=variant-page-route]').inputValue(), '/blog-variant-a/[slug]');
  await shot('13-sveltekit-dynamic-route.png');
  await page.locator('[data-testid=variant-page-save]').click();
  await page.waitForTimeout(SETTLE_MS);
  assert.match(file('src/routes/blog-variant-a/[slug]/+page.svelte'), /Variant route/);
  await waitFor('/blog-variant-a/secondo', /Variant route: secondo/);
  assert.match(await html('/blog/primo-post'), /Post: primo-post/);
  assert.equal(file('src/routes/blog/[slug]/+page.svelte'), post('Post'));

  const second = await createVariant(ROOT, { name: 'Variant B', routes: ['/blog/primo-post'] });
  await writeOverride(ROOT, second.id, 'src/routes/blog/[slug]/+page.svelte', post('Variant value'));
  await openSave(second.id);
  await page.locator('[data-testid=variant-page-value]').click();
  assert.equal(await page.locator('[data-testid=variant-page-route]').inputValue(), '/blog/primo-post-variant-b');
  await shot('13-sveltekit-dynamic-value.png');
  await page.locator('[data-testid=variant-page-save]').click();
  await page.waitForTimeout(SETTLE_MS);
  await waitFor('/blog/primo-post-variant-b', /Variant value: primo-post/);
  assert.doesNotMatch(file('src/routes/blog/primo-post-variant-b/+page.svelte'), /params/);
  assert.match(await html('/blog/primo-post'), /Post: primo-post/);
  await page.goto(`${base}/blog/primo-post-variant-b`);
  await shot('13-sveltekit-dynamic-value-page.png');
}

async function reactRouter() {
  const home = file('app/routes/home.tsx');
  const routes = file('app/routes.ts');
  const made = await createVariant(ROOT, { name: 'Variant B', routes: ['/'] });
  await writeOverride(ROOT, made.id, 'app/routes/home.tsx', home.replace('Plan your launch in an afternoon', 'Plan it in minutes'));
  await openSave(made.id);
  await page.locator('[data-testid=variant-page-route]').fill('/home-b');
  await shot('13-react-router-dialog.png');
  await page.locator('[data-testid=variant-page-save]').click();
  await page.waitForTimeout(SETTLE_MS);
  assert.match(file('app/routes.ts'), /route\('home-b', 'routes\/home-b\.tsx'\)/);
  await waitFor('/home-b', /Plan it in minutes/);
  assert.match(await html('/'), /Plan your launch in an afternoon/);
  assert.equal(file('app/routes/home.tsx'), home);
  assert.notEqual(file('app/routes.ts'), routes);
  await page.goto(`${base}/home-b`);
  await shot('13-react-router-home-b.png');
}

async function nextApp() {
  const home = file('app/page.jsx');
  const made = await createVariant(ROOT, { name: 'Variant B', routes: ['/'] });
  await writeOverride(ROOT, made.id, 'app/page.jsx', home.replace('Plan your launch in an afternoon', 'Plan it in minutes'));
  const saved = await panel.variants.toPage(made.id, '/home-b', SharedChoice.Copy, DynamicChoice.Route);
  assert.deepEqual(saved, { ok: true, route: '/home-b' });
  await waitFor('/home-b', /Plan it in minutes/);
  assert.match(await html('/'), /Plan your launch in an afternoon/);
  assert.equal(file('app/page.jsx'), home);
  await page.goto(`${base}/home-b`);
  await shot('13-next-app-home-b.png');
}

const RUN: Record<Scenario, () => Promise<void>> = {
  [Scenario.SvelteKitDynamic]: sveltekitDynamic,
  [Scenario.ReactRouter]: reactRouter,
  [Scenario.NextApp]: nextApp
};

await RUN[SCENARIO]();
console.log(`variant to page all (${SCENARIO}): ok`);
await panel.close();
process.exit(0);
