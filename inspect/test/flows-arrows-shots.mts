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

const root = mkdtempSync(join(tmpdir(), 'flows-arrows-'));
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
write('src/routes/+layout.svelte', `<script>\n  let { children } = $props();\n</script>\n<header><b>Northwind</b><a href="/">Home</a></header>\n{@render children()}\n<style>${CSS}</style>`);
write('src/routes/+page.svelte', `<section class="hero"><h1>Pricing</h1><div class="plans"><div class="plan"><h2>Free</h2><p>For trying it out</p></div><div class="plan pro"><h2>Pro</h2><p>For teams that ship</p><a class="cta" href="/signup">Prova Pro</a></div><div class="plan"><h2>Scale</h2><p>For everyone else</p></div></div></section><style>${CSS}.plans{display:grid;grid-template-columns:repeat(3,1fr);gap:32px;margin-top:16px}.plan{border:1px solid #2c3558;border-radius:20px;padding:40px;min-height:200px;display:flex;flex-direction:column;gap:12px}.plan.pro{border-color:#ff6a1a}.plan h2{font-size:44px;margin:0}</style>`);
write('src/routes/signup/+page.svelte', `<script>\n  import { goto } from '$app/navigation';\n</script>\n<section class="hero"><h1>Create your account</h1></section>\n<form onsubmit={(e) => { e.preventDefault(); goto('/welcome'); }}>\n  <input name="company" aria-label="Company" placeholder="Company" />\n  <button class="cta" type="submit">Create account</button>\n</form>\n<style>${CSS}</style>`);
write('src/routes/welcome/+page.svelte', `<section class="hero"><h1>Welcome aboard</h1><p>Your workspace is ready.</p></section><style>${CSS}</style>`);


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
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByLabel('Company').fill('Acme');
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByRole('button', { name: 'Create account' }).click();
await page.waitForTimeout(STEP_PAUSE_MS * 1.5);
await page.locator('[data-testid=record-stop]').click();
await page.locator('[data-testid=record-name]').fill('Pricing');
await page.locator('[data-testid=record-save]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-snap]').length === 4, undefined, { timeout: 30_000 });
await page.waitForTimeout(1500);

const saved = JSON.parse(readFileSync(join(flowsDir, 'pricing.json'), 'utf8'));
for (const [i, step] of saved.steps.entries()) {
  console.log(i, step.kind, JSON.stringify(step.box));
}
assert.ok(saved.steps[0].box && Object.values(saved.steps[0].box).every((v) => (v as number) >= 0 && (v as number) <= 1), 'the first step keeps a box in 0..1');
assert.ok(saved.steps.every((s: { rect?: unknown }) => !('rect' in s)), 'no pixel rect is saved');
assert.equal(saved.steps[3].box, null, 'the last picture has no element');
await page.screenshot({ path: join(SHOTS, '00-after-save.png'), timeout: 30_000 });
assert.equal(await page.locator('[data-testid=flow-ring]').count(), 3, 'a ring on each element that was used');
assert.equal(await page.locator('[data-testid=flow-dot].anchored').count(), 3, 'a coloured dot at the start of each arrow');

await page.keyboard.press('0');
await page.waitForTimeout(600);
const snaps = page.locator('[data-testid=flow-snap]');
await page.mouse.move((await snaps.first().boundingBox())!.x + 4, (await snaps.first().boundingBox())!.y + 200);
await page.keyboard.down('Control');
for (let i = 0; i < 80 && parseInt((await page.locator('[data-testid=canvas-zoom]').getAttribute('data-percent'))!) < 55; i++) {
  await page.mouse.wheel(0, -20);
  await page.waitForTimeout(40);
}
await page.keyboard.up('Control');
await page.waitForTimeout(800);
const first = (await snaps.first().boundingBox())!;
const second = (await snaps.nth(1).boundingBox())!;
const clip = { x: Math.max(first.x - 30, 0), y: Math.max(first.y - 30, 0), width: Math.min(second.x + second.width - first.x + 60, 1590), height: Math.min(first.height + 80, 990) };
await page.screenshot({ path: join(SHOTS, '01-ring-and-arrow.png'), clip });
const ring = (await page.locator('[data-testid=flow-ring]').first().boundingBox())!;
await page.screenshot({ path: join(SHOTS, '02-zoom-on-element.png'), clip: { x: Math.max(ring.x - 120, 0), y: Math.max(ring.y - 80, 0), width: 900, height: 360 } });
await page.screenshot({ path: join(SHOTS, '03-whole-flow.png') });

await page.evaluate(() => {
  const w = window as unknown as { toHost: (m: { kind: string }) => unknown; __answer?: { png: string | null; text: string | null } };
  const orig = w.toHost;
  w.toHost = (m) => (m.kind === 'agent-answer' && (w.__answer = m as never), orig(m));
  window.postMessage({ kind: 'agent-ask', id: 9001, ask: 'canvas-shot', selection: false, canvas: { target: 'flows' } }, '*');
});
await page.waitForFunction(() => (window as unknown as { __answer?: unknown }).__answer !== undefined, undefined, { timeout: 30_000 });
const answer = await page.evaluate(() => (window as unknown as { __answer: { png: string | null; text: string | null } }).__answer);
assert.ok(answer.png, `the agent screenshot answered: ${answer.text}`);
writeFileSync(join(SHOTS, '04-agent-canvas-shot.png'), Buffer.from(answer.png!, 'base64'));
console.log('shots in', SHOTS);
await panel.close();
process.exit(0);
