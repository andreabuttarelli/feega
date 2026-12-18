import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const STEP_PAUSE_MS = 1800;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-reveal-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const CSS = `
:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
:global(a){color:inherit;text-decoration:none}
header{display:flex;align-items:center;gap:32px;padding:28px 64px;border-bottom:1px solid #222a44;font-size:22px}
header b{font-size:28px;margin-right:auto}
.cta{background:#ff6a1a;color:#fff;padding:14px 28px;border-radius:12px;border:0;font-size:22px;display:inline-block}
.hero{padding:32px 64px;font-size:26px}
.hero h1{font-size:64px;margin:0 0 16px;letter-spacing:-3px}
form{display:grid;gap:20px;max-width:560px;padding:0 64px}
input{padding:16px;border-radius:12px;border:1px solid #2c3558;background:#151c36;color:#fff;font-size:22px}
`;

write('src/routes/+layout.svelte', `<script>\n  let { children } = $props();\n</script>\n<header><b>Northwind</b><a href="/">Home</a><details class="menu"><summary aria-label="Menu">Menu</summary><nav><a href="/pricing">Pricing</a></nav></details></header>\n{@render children()}\n<style>${CSS}details.menu nav{position:absolute;background:#151c36;padding:16px 24px;border-radius:12px;margin-top:8px}</style>`);
write('src/routes/+page.svelte', `<section class="hero"><h1>Pricing</h1><p>Scroll down to pick a plan.</p><div style="height:1500px"></div><a class="cta" style="margin-left:620px" href="/signup">Prova Pro</a><div style="height:1200px"></div></section><style>${CSS}</style>`);
write('src/routes/signup/+page.svelte', `<section class="hero"><h1>Create your account</h1></section><style>${CSS}</style>`);
write('src/routes/pricing/+page.svelte', `<section class="hero"><h1>Plans</h1><p>Free and Pro.</p></section><style>${CSS}</style>`);

const hidden = { name: 'Hidden link', slug: 'hidden', start: '/', viewport: { w: 1280, h: 800 }, steps: [
  { url: '/', kind: 'click', label: "Click 'Pricing'", name: 'Pricing', src: null, box: null, image: 'hidden/01.webp' },
  { url: '/pricing', kind: 'navigate', label: 'Go to /pricing', src: null, box: null, image: 'hidden/02.webp' }
] };

const panel = await openPanel(root, DARK);
const { page } = panel;
page.setDefaultTimeout(60_000);
await page.setViewportSize({ width: 1600, height: 1000 });
const app = page.frameLocator('[data-testid=app-frame]');
const flowsDir = join(root, '.feega/flows');

await page.waitForTimeout(SETTLE_MS * 2);
await page.locator('[data-testid=pages-canvas]').click({ position: { x: 6, y: 400 } });
await page.keyboard.press('g');
await page.locator('[data-testid=canvas-record], [data-testid=canvas-record-first]').first().waitFor({ timeout: 120_000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=canvas-record], [data-testid=canvas-record-first]').first().click();
await page.locator('[data-testid=record-bar]').waitFor();
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByText('Prova Pro').click();
await page.waitForTimeout(STEP_PAUSE_MS * 4);
await page.screenshot({ path: join(SHOTS, 'after-click.png') });
await page.locator('[data-testid=record-stop]').click();
await page.locator('[data-testid=record-name]').fill('Below the fold');
await page.locator('[data-testid=record-save]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-snap]').length >= 3, undefined, { timeout: 30_000 }).catch(async (error) => {
  await page.screenshot({ path: join(SHOTS, 'stuck.png') });
  console.log('files', existsSync(flowsDir) ? readdirSync(flowsDir) : 'none', await page.locator('[data-testid=flow-snap]').count());
  throw error;
});
await page.waitForTimeout(1500);

const fold = JSON.parse(readFileSync(join(flowsDir, 'below-the-fold.json'), 'utf8'));
for (const [i, step] of fold.steps.entries()) {
  console.log('fold', i, step.kind, step.scroll ?? '', JSON.stringify(step.box));
}
assert.deepEqual(fold.steps.map((s: { kind: string }) => s.kind), ['scroll', 'click', 'navigate'], 'a scroll step comes first');
assert.match(fold.steps[0].label, /Scroll to 'Prova Pro'/);
assert.ok(fold.steps[0].scroll > 0, 'the scroll offset is saved');
assert.ok(fold.steps[1].box && fold.steps[1].box.y < 0.75, 'the element sits inside the picture');
await page.screenshot({ path: join(SHOTS, '10-below-fold-flow.png'), timeout: 30_000 });

await page.waitForFunction(() => document.querySelector('[data-testid=flow-scroll-mark]') !== null, undefined, { timeout: 30_000 });
assert.equal(await page.locator('[data-testid=flow-scroll-mark]').count(), 1, 'one scroll indicator');

write('.feega/flows/hidden.json', JSON.stringify(hidden));
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=flow-row]', { hasText: 'Hidden link' }).first().waitFor({ timeout: 30_000 });
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=flow-replay]')].every((b) => !(b as HTMLButtonElement).disabled && b.textContent !== 'Replaying…'), undefined, { timeout: 40_000, polling: 1000 }).catch(async (error) => {
  await page.screenshot({ path: join(SHOTS, 'stuck2.png') });
  console.log(await page.locator('[data-testid=flow-replay]').evaluateAll((bs) => bs.map((b) => `${b.textContent}:${(b as HTMLButtonElement).disabled}`)), readdirSync(flowsDir));
  throw error;
});
const alreadyOpened = () => (JSON.parse(readFileSync(join(flowsDir, 'hidden.json'), 'utf8')).steps as { kind: string }[]).some((s) => s.kind === 'open');
if (!alreadyOpened()) {
  await page.locator('[data-testid=flow-row]', { hasText: 'Hidden link' }).locator('[data-testid=flow-replay]').first().click();
  await page.waitForFunction(() => ![...document.querySelectorAll('[data-testid=flow-replay]')].some((b) => b.textContent === 'Replaying…'), undefined, { timeout: 120_000 });
}
await page.waitForTimeout(8000);
const menu = JSON.parse(readFileSync(join(flowsDir, 'hidden.json'), 'utf8'));
for (const [i, step] of menu.steps.entries()) {
  console.log('menu', i, step.kind, step.label, JSON.stringify(step.box), step.image);
}
assert.deepEqual(menu.steps.map((s: { kind: string }) => s.kind), ['open', 'click', 'navigate'], 'the menu is a step of its own');
assert.match(menu.steps[0].label, /Open 'Menu'/);
assert.ok(menu.steps[0].box && menu.steps[1].box, 'both steps carry their own element');
assert.equal(new Set(menu.steps.map((s: { image: string }) => s.image)).size, 3, 'each step has its own picture');
await page.keyboard.press('0');
await page.waitForTimeout(800);
await page.screenshot({ path: join(SHOTS, '11-menu-flow.png'), timeout: 30_000 });
await page.screenshot({ path: join(SHOTS, '12-all-flows.png'), timeout: 30_000 });
console.log('shots in', SHOTS);
await panel.close();
process.exit(0);
