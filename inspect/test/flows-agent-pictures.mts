import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('../../landing', import.meta.url));
const SETTLE_MS = 2000;
const WAIT_MS = 240_000;
const VIEWPORT = { w: 1280, h: 800 };
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-agent-'));
cpSync(SITE, root, { recursive: true, filter: (from) => !/node_modules|\.svelte-kit|\/e2e/.test(from) });
symlinkSync(join(SITE, 'node_modules'), join(root, 'node_modules'));

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
await page.waitForTimeout(8000);
await page.locator('[data-testid=flows-mode]').click();
await page.waitForTimeout(SETTLE_MS);

const bridge = await panel.flowBridge();
const save = async (flow: unknown) => (await fetch(`http://${bridge.host}:${bridge.port}/flow/save`, { method: 'POST', headers: { authorization: `Bearer ${bridge.token}`, 'content-type': 'application/json' }, body: JSON.stringify(flow) })).json() as Promise<{ ok: boolean; error?: string; slug?: string; pictures?: number }>;

const pictured = () => page.locator('[data-testid=flow-snap] img').count();
const bare = () => page.locator('[data-testid=flow-snap] .empty').count();

const agentFlow = {
  name: 'Agent pricing',
  start: '/',
  viewport: VIEWPORT,
  steps: [
    { url: '/', kind: 'click', label: "Click 'pricing'", name: 'pricing' },
    { url: '/pricing', kind: 'navigate', label: 'Go to /pricing' }
  ]
};

const started = Date.now();
const saved = await save(agentFlow);
console.log('agent save', saved, `${Date.now() - started}ms`);
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '1-agent-save.png') });
console.log('cards with picture', await pictured(), 'without', await bare());
assert.equal(saved.ok, true, saved.error);
assert.equal(await bare(), 0);
assert.equal(await pictured(), agentFlow.steps.length);

const broken = await save({ name: 'Agent broken', start: '/', viewport: VIEWPORT, steps: [{ url: '/', kind: 'click', label: "Click 'no such button'", name: 'no such button' }, { url: '/pricing', kind: 'navigate', label: 'Go to /pricing' }] });
console.log('agent broken save', broken);
assert.equal(broken.ok, false);
assert.match(broken.error ?? '', /Step 1 \(Click 'no such button'\) failed/);
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '2-agent-error.png') });

const written = {
  name: 'Written by hand',
  slug: 'written-by-hand',
  start: '/',
  viewport: VIEWPORT,
  steps: [
    { url: '/', kind: 'click', label: "Click 'pricing'", src: null, rect: null, image: '', name: 'pricing' },
    { url: '/pricing', kind: 'navigate', label: 'Go to /pricing', src: null, rect: null, image: '' }
  ]
};
mkdirSync(join(root, '.feega/flows'), { recursive: true });
writeFileSync(join(root, '.feega/flows/written-by-hand.json'), `${JSON.stringify(written, null, 2)}\n`);
const before = await pictured();
await page.waitForFunction((n) => document.querySelectorAll('[data-testid=flow-snap] img').length >= n + 2, before, { timeout: WAIT_MS });
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '3-file-on-disk.png') });
console.log('after disk drop: pictured', await pictured(), 'bare', await bare());
assert.ok(existsSync(join(root, '.feega/flows/written-by-hand/01.webp')));
assert.ok(existsSync(join(root, '.feega/flows/written-by-hand/02.webp')));

await bridge.close();
await panel.close();
console.log('ok');
process.exit(0);
