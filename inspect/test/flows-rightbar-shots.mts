import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const RUN_TIMEOUT_MS = 180_000;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-rightbar-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));
const CSS = `:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}:global(a){display:inline-block;background:#ff6a1a;color:#fff;padding:14px 28px;border-radius:12px;text-decoration:none;margin-right:16px}.hero{padding:110px 64px;font-size:30px}h1{font-size:88px;margin:0 0 24px}`;
write('src/routes/+page.svelte', `<section class="hero"><h1>Home</h1><a href="/pricing">See pricing</a></section><style>${CSS}</style>`);
write('src/routes/pricing/+page.svelte', `<section class="hero"><h1>Pricing</h1><p>One plan.</p></section><style>${CSS}</style>`);

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
const app = page.frameLocator('[data-testid=app-frame]');
await app.getByText('See pricing').waitFor({ timeout: 60_000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS * 2);
await page.screenshot({ path: join(SHOTS, '01-flows-sidebar.png') });

await page.locator('[data-testid=canvas-swarm]').click();
await page.locator('[data-testid=swarm-empty]').waitFor();
await page.screenshot({ path: join(SHOTS, '02-tests-empty.png') });

await page.locator('[data-testid=swarm-start-demo]').click();
await page.waitForTimeout(6000);
await page.screenshot({ path: join(SHOTS, '03-tests-running.png') });
await page.locator('[data-testid=swarm-panel]').waitFor({ timeout: RUN_TIMEOUT_MS });
await page.waitForTimeout(1000);
await page.screenshot({ path: join(SHOTS, '04-tests-summary.png') });
await page.locator('[data-testid=swarm-panel] .close').click();
await page.locator('[data-testid=swarm-past-run]').waitFor();
await page.screenshot({ path: join(SHOTS, '05-tests-past-runs.png') });

console.log('flows rightbar shots: ok');
await panel.close();
