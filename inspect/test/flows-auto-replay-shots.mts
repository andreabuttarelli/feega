import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ToView } from '../src/messages.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const NOTICE_TIMEOUT_MS = 60_000;
const VIEWPORT = { w: 1280, h: 800 };
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-auto-'));
cpSync(SITE, root, { recursive: true });
rmSync(join(root, '.feega/swarm.json'), { force: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const WITH_BUTTON = `<section><h1>Launch in an afternoon</h1><a href="/signup">Get started</a></section>`;
const WITHOUT_BUTTON = `<section><h1>Launch in an afternoon</h1></section>`;
write('src/routes/+page.svelte', WITH_BUTTON);
write('src/routes/signup/+page.svelte', `<section><h1>Create your account</h1></section>`);

const picture = (image: string) => {
  mkdirSync(join(root, '.feega/flows', 'signup'), { recursive: true });
  execFileSync('magick', ['-size', `${VIEWPORT.w}x${VIEWPORT.h}`, 'xc:#2f6bff', join(root, '.feega/flows', image)]);
};
picture('signup/01.webp');
picture('signup/02.webp');
write('.feega/flows/signup.json', JSON.stringify({
  name: 'Sign up', slug: 'signup', start: '/', viewport: VIEWPORT,
  steps: [
    { url: '/', kind: 'click', label: "Click 'Get started'", src: 'src/routes/+page.svelte:1:50', rect: null, image: 'signup/01.webp', name: 'Get started' },
    { url: '/signup', kind: 'navigate', label: 'Go to /signup', src: null, rect: null, image: 'signup/02.webp' }
  ]
}, null, 2));

const PAGE_FILE = 'src/routes/+page.svelte';
const edit = async (text: string) => {
  write(PAGE_FILE, text);
  await panel.reply({ kind: ToView.FilesChanged, files: [PAGE_FILE] });
};

const panel = await openPanel(root, DARK);
const { page } = panel;
await page.setViewportSize({ width: 1600, height: 1000 });
const app = page.frameLocator('[data-testid=app-frame]');
await app.getByText('Get started').waitFor({ timeout: 30_000 });
await page.waitForTimeout(SETTLE_MS);

await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=flow-replay]').first().click();
await page.locator('[data-testid=flow-mark][data-mark=passed]').waitFor({ timeout: NOTICE_TIMEOUT_MS });
await page.screenshot({ path: join(SHOTS, '1-passing.png') });

await page.locator('[data-testid=design-mode]').click();
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '1b-design.png') });
await edit(WITHOUT_BUTTON);
await page.locator('[data-testid=flow-broken]').waitFor({ state: 'attached', timeout: NOTICE_TIMEOUT_MS });
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '2a-attached.png') });
console.log('notice:', await page.locator('[data-testid=flow-broken]').innerText());
assert.match(await page.locator('[data-testid=flow-broken]').innerText(), /Flow 'Sign up' broke at step 1/);
await page.screenshot({ path: join(SHOTS, '2-notice-in-design.png') });

await page.locator('[data-testid=flow-broken-show]').click();
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '3a-after-show.png') });
console.log('marks', await page.locator('[data-testid=flow-mark]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.mark)));
await page.locator('[data-testid=flow-mark][data-mark=broken]').waitFor({ timeout: NOTICE_TIMEOUT_MS });
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '3-broken-in-flows.png') });

await edit(WITH_BUTTON);
await page.locator('[data-testid=flow-mark][data-mark=passed]').waitFor({ timeout: NOTICE_TIMEOUT_MS });
assert.equal(await page.locator('[data-testid=flow-broken]').count(), 0);
await page.screenshot({ path: join(SHOTS, '4-recovered.png') });
console.log('ok');
process.exit(0);
