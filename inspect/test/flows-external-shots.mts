import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const STEP_PAUSE_MS = 2200;
mkdirSync(SHOTS, { recursive: true });

const PAGE_CSS = 'body{margin:0;font-family:Inter,system-ui,sans-serif;background:#10182f;color:#e8ecf7}header{padding:24px 56px;border-bottom:1px solid #26305a;font-size:22px}main{padding:90px 56px}h1{font-size:72px;margin:0 0 20px;letter-spacing:-2px}p{font-size:26px}a,button{display:inline-block;background:#2d6bff;color:#fff;padding:14px 26px;border-radius:12px;border:0;font-size:22px;text-decoration:none;cursor:pointer}';
const pageOf = (title: string, body: string) => `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>${PAGE_CSS}</style></head><body><header><b>Pricing site</b></header><main><h1>${title}</h1>${body}</main></body></html>`;

const b = createServer((req, res) => {
  const pages: Record<string, string> = {
    '/': pageOf('Pricing home', '<p>The product website, served from another dev server.</p><a href="/pricing">See plans</a>'),
    '/pricing': pageOf('Plans', '<p>One plan, no surprises.</p><a href="/welcome">Choose the plan</a>'),
    '/welcome': pageOf('Welcome aboard', '<p>Your plan is active.</p>')
  };
  const html = pages[(req.url ?? '/').split('?')[0]];
  res.writeHead(html ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'" }).end(html ?? 'not found');
});
await new Promise<void>((resolve) => b.listen(0, '127.0.0.1', resolve));
const bPort = (b.address() as { port: number }).port;

const root = mkdtempSync(join(tmpdir(), 'flows-external-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));
const CSS = `:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}:global(a),:global(button){display:inline-block;background:#ff6a1a;color:#fff;padding:14px 28px;border-radius:12px;border:0;font-size:22px;text-decoration:none;margin-right:16px;cursor:pointer}.hero{padding:110px 64px;font-size:30px}h1{font-size:88px;margin:0 0 24px;letter-spacing:-3px}`;
write('src/routes/+page.svelte', `<section class="hero"><h1>The web app</h1><p>Sign in, then pick a plan on the website.</p><a href="http://localhost:${bPort}/pricing">See pricing</a><form method="POST" action="?/trial" style="display:inline"><button type="submit">Start the trial</button></form></section><style>${CSS}</style>`);
write('src/routes/+page.server.ts', `import { redirect } from '@sveltejs/kit';\nexport const actions = { trial: async () => redirect(303, 'http://localhost:${bPort}/welcome') };\n`);

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
const app = page.frameLocator('[data-testid=app-frame]');
const flowsDir = join(root, '.feega/flows');
const routeB = `/@localhost-${bPort}`;

await app.getByText('See pricing').waitFor({ timeout: 60_000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);

await page.locator('[data-testid=new-page]').click();
await page.locator('[data-testid=new-page-web]').click();
await page.locator('[data-testid=web-page-input]').fill('ftp://files.example/x');
await page.locator('[data-testid=web-page-input]').press('Enter');
assert.match(await page.locator('[data-testid=web-page-refusal]').innerText(), /http/i, 'only http and https can be added');
await page.locator('[data-testid=web-page-input]').fill(`localhost:${bPort}/pricing`);
await page.locator('[data-testid=web-page-input]').press('Enter');
await page.waitForFunction(() => document.querySelectorAll('[data-testid=canvas-external]').length === 1, undefined, { timeout: 30_000 });
await page.waitForTimeout(SETTLE_MS * 1.5);
assert.equal(await page.locator('[data-testid=web-page-row]').count(), 1, 'the added page is listed');
assert.match(await page.locator('[data-testid=canvas-external]').innerText(), /external/i, 'the card says it is external');
assert.equal(await page.locator('[data-testid=canvas-comment]').count(), 0, 'no source-edit affordance on the external card');
await page.screenshot({ path: join(SHOTS, '01-flows-with-external-card.png') });

await page.locator('[data-testid=canvas-row-name]', { hasText: `localhost:${bPort}` }).click();
await page.locator('[data-testid=pages-canvas]').waitFor({ state: 'detached' });
await app.getByText('Choose the plan').waitFor({ timeout: 30_000 });
await page.screenshot({ path: join(SHOTS, '02-external-page-open-in-editor.png') });
await page.locator('[data-testid=layers-tab]').click();
await page.locator('[data-testid=page-row][data-route="/"]').click();
await app.getByText('See pricing').waitFor({ timeout: 30_000 });
await page.waitForTimeout(SETTLE_MS);

await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.locator('[data-testid=canvas-record]').click();
await page.locator('[data-testid=record-bar]').waitFor();
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByText('See pricing').click();
await app.getByText('Choose the plan').waitFor({ timeout: 30_000 });
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByText('Choose the plan').click();
await app.getByText('Your plan is active.').waitFor({ timeout: 30_000 });
await page.waitForTimeout(STEP_PAUSE_MS * 1.5);
assert.match(await page.locator('[data-testid=record-count]').innerText(), /2 steps/, 'a click on A and a click on B');
await page.screenshot({ path: join(SHOTS, '03-recording-across-origins.png') });
await page.locator('[data-testid=record-stop]').click();
await page.locator('[data-testid=record-name]').fill('Landing to plan');
await page.locator('[data-testid=record-save]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-snap]').length === 3, undefined, { timeout: 30_000 });
await page.waitForTimeout(1500);

const saved = JSON.parse(readFileSync(join(flowsDir, 'landing-to-plan.json'), 'utf8'));
assert.deepEqual(saved.steps.map((s: { url: string }) => s.url), ['/', `${routeB}/pricing`, `${routeB}/welcome`], 'the journey goes from the project to the card of the other origin');
assert.equal(await page.locator('[data-testid=flow-arrow].cross').count(), 1, 'one dashed arrow where the journey changes origin');
await page.screenshot({ path: join(SHOTS, '04-journey-dashed-edge.png') });

await page.locator('[data-testid=flow-replay]').evaluate((el) => (el as HTMLElement).click());
await page.waitForFunction(() => document.querySelector('[data-testid=flow-replay]')?.textContent === 'Check again', undefined, { timeout: 120_000 });
assert.equal(await page.locator('[data-testid=flow-broken]').count(), 0, 'replaying through A then B works');
assert.equal(await page.locator('[data-testid=flow-snap][data-status=passed]').count(), 3, 'every step checked');
await page.screenshot({ path: join(SHOTS, '05-replay-through-both.png') });

console.log('flows external: ok');
await panel.close();
b.close();
