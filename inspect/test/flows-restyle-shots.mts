import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const VIEWPORT = { w: 1280, h: 800 };
const PHONE_VIEWPORT = { w: 390, h: 844 };
const MIN_CANVAS_WIDTH = 800;
type Seed = { name: string; slug: string; color: string; viewport?: { w: number; h: number }; steps: string[][] };
const FLOWS: Seed[] = [
  { name: 'Onboarding', slug: 'onboarding', color: '#ff6a1a', steps: [['/', 'Click Get started'], ['/signup', 'Type in Company'], ['/signup', 'Submit Create account'], ['/welcome', 'Go to /welcome']] },
  { name: 'Mobile', slug: 'mobile', color: '#7a3cff', viewport: PHONE_VIEWPORT, steps: [['/', 'Click Menu'], ['/welcome', 'Go to /welcome']] },
  { name: 'Browsing', slug: 'browsing', color: '#2f6bff', steps: [['/', 'Click Home'], ['/welcome', 'Go to /welcome'], ['/', 'Click Home']] }
];
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-restyle-'));
cpSync(SITE, root, { recursive: true });
rmSync(join(root, '.feega/swarm.json'), { force: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

write('src/routes/+page.svelte', `<section><h1>Launch in an afternoon</h1><a href="/signup">Get started</a></section>`);
write('src/routes/signup/+page.svelte', `<section><h1>Create your account</h1><a href="/welcome">Create account</a></section>`);
write('src/routes/welcome/+page.svelte', `<section><h1>Welcome aboard</h1></section>`);

const seeded = process.env.SEEDED === '1';
if (seeded) {
  for (const flow of FLOWS) {
    const size = flow.viewport ?? VIEWPORT;
    const steps = flow.steps.map(([url, label], i) => {
      const image = `${flow.slug}/0${i + 1}.webp`;
      mkdirSync(join(root, '.feega/flows', flow.slug), { recursive: true });
      execFileSync('magick', ['-size', `${size.w}x${size.h}`, `xc:${flow.color}`, '-fill', 'white', '-draw', `rectangle 40,${80 + i * 60} ${size.w - 40},${140 + i * 60}`, join(root, '.feega/flows', image)]);
      return { url, kind: 'click', label, src: null, rect: null, image };
    });
    write(`.feega/flows/${flow.slug}.json`, JSON.stringify({ name: flow.name, slug: flow.slug, start: flow.steps[0][0], viewport: size, steps }, null, 2));
  }
}

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
const app = page.frameLocator('[data-testid=app-frame]');
await app.getByText('Get started').waitFor({ timeout: 30_000 });
await page.waitForTimeout(SETTLE_MS);

await page.locator('[data-testid=flows-mode]').click();
await page.waitForTimeout(SETTLE_MS);
console.log(await page.evaluate(() => {
  const main = document.querySelector('main')!;
  const pick = (el: Element | null) => (el ? { cls: el.className.toString(), rect: JSON.stringify(el.getBoundingClientRect()), css: getComputedStyle(el).display + '/' + getComputedStyle(el).position } : null);
  return JSON.stringify({ main: { attrs: [...main.attributes].map((a) => `${a.name}=${a.value.slice(0, 120)}`) , rect: main.getBoundingClientRect() }, view: pick(main.querySelector(':scope > .view')), canvas: pick(document.querySelector('[data-testid=pages-canvas]')), left: pick(main.querySelector(':scope > .left')) }, null, 1);
}));
console.log('frames', await page.locator('[data-testid=canvas-frame]').count(), 'none', await page.locator('[data-testid=flows-none]').count());
await page.locator('[data-testid=pages-canvas]').waitFor();
const box = (await page.locator('[data-testid=pages-canvas]').boundingBox())!;
console.log('pages-canvas box', JSON.stringify(box));
await page.screenshot({ path: join(SHOTS, seeded ? 'flows-seeded.png' : 'flows-empty.png') });
assert.ok(box.width > MIN_CANVAS_WIDTH, 'the Flows canvas has width');
if (seeded) {
  await page.locator('[data-testid=flows-mode-phone]').click();
  await page.waitForTimeout(SETTLE_MS);
  await page.screenshot({ path: join(SHOTS, 'flows-phone.png') });
  await page.locator('[data-testid=design-mode]').click();
  await page.locator('[data-testid=page-row]').first().waitFor();
  await page.locator('[data-testid=pages-problems-filter]').waitFor({ timeout: 30_000 });
  await page.screenshot({ path: join(SHOTS, 'pages-issues.png') });
  await page.locator('[data-testid=pages-problems-filter]').click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOTS, 'pages-problems-filter.png') });
}
process.exit(0);
