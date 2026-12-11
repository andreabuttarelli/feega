import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CloudComment } from '../src/host/cloud-api.ts';
import type { CommentsCloud } from '../src/host/comments.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SESSION = 's1';
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-review-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));
write('src/routes/+page.svelte', '<main><h1>Northwind</h1><p class="lead">Plan your launch in an afternoon.</p><p style="margin:48px 0"><a href="/pricing">Pricing</a></p><p style="margin:48px 0"><a href="/about">About</a></p><p><a href="/menu">Menu</a></p></main>');
write('src/routes/pricing/+page.svelte', '<main><h1>Pricing</h1><p class="lead">One plan for every team.</p><p style="margin:48px 0"><a href="/signup">Start now</a></p><p style="margin:48px 0"><a href="/">Home</a></p></main>');
write('src/routes/signup/+page.svelte', '<main><h1>Sign up</h1><a href="/">Home</a></main>');
write('src/routes/about/+page.svelte', '<main><h1>About</h1><a href="/signup">Join us</a></main>');
write('src/routes/+error.svelte', '<h1>Nothing here</h1>');
write('src/routes/menu/+page.svelte', `<script>
  import { browser } from '$app/environment';
  let open = $state(false);
  let sub = $state(false);
  let dlg;
  const items = browser ? fetch('/api/items').then((r) => (r.ok ? r.json() : Promise.reject(new Error('failed')))) : new Promise(() => {});
</script>
<main>
  <h1>Menu</h1>
  <button type="button" aria-haspopup="true" aria-expanded={open} onclick={() => { open = !open; if (!open) sub = false; }}>Products</button>
  {#if open}
    <ul><li>Alpha</li><li><button type="button" aria-haspopup="true" aria-expanded={sub} onclick={() => (sub = !sub)}>More</button>{#if sub}<ul><li>Deep one</li><li>Deep two</li></ul>{/if}</li></ul>
  {/if}
  <button type="button" aria-haspopup="dialog" aria-controls="dlg" onclick={() => dlg.showModal()}>Open modal</button>
  <dialog id="dlg" bind:this={dlg}><p>Are you sure?</p><button type="button" onclick={() => dlg.close()}>Close</button></dialog>
  {#await items}<p>Loading</p>{:then list}{#if list.length === 0}<p>Nothing yet</p>{:else}<ul>{#each list as item}<li>{item}</li>{/each}</ul>{/if}{:catch e}<p>Failed</p>{/await}
</main>`);
write('src/routes/api/items/+server.ts', "import { json } from '@sveltejs/kit';\nexport const GET = () => json(['Apples', 'Pears']);");
write('src/routes/contact/+page.svelte', '<main><h1>Contact</h1><p>hi@northwind.test</p></main>');
write('src/routes/+layout.svelte', '<script>\n  let { children } = $props();\n</script>\n\n{@render children()}\n<footer style="margin-top:200px"><a href="/contact">Contact</a></footer>');

const stored: CloudComment[] = [];
const cloud: CommentsCloud = {
  sessionId: () => SESSION,
  api: {
    comments: async () => [...stored],
    revisions: async () => ({ status: 'open', revisions: [] }),
    publishRevision: async () => ({ id: 'r1', number: 1 }),
    addComment: async (id, draft) => {
      const made: CloudComment = { id: `c${stored.length + 1}`, sessionId: id, authorId: 'u1', authorName: 'Vera', parentId: null, createdAt: new Date(Date.now() + stored.length * 1000).toISOString(), resolvedAt: null, resolvedBy: null, ...draft, parentId: draft.parentId ?? null };
      stored.push(made);
      return made;
    },
    resolve: async (_id, commentId) => {
      const found = stored.find((c) => c.id === commentId)!;
      found.resolvedAt = new Date().toISOString();
      return found;
    }
  }
};

const edgesNowInOrder = () => page.locator('[data-testid=flow-arrow]').evaluateAll((els) => els.map((el) => el.getAttribute('data-edge')));
const panel = await openPanel(root, DARK, cloud);
const { page } = panel;
await page.evaluate(() => window.postMessage({ kind: 'share', state: 'live', available: true, name: 'Vera', visibility: 'link', orgSharing: false, teamUrl: '', url: 'https://x.test/s1', visitors: [], notice: false }, '*'));
const shot = async (name: string) => {
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await page.locator('[data-testid=pages-tab]').click();
await page.locator('[data-testid=canvas-open-pages]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);
const edgesNow = () => page.locator('[data-testid=flow-arrow]').evaluateAll((els) => els.map((el) => el.getAttribute('data-edge')).sort());
const FIXTURE_EDGES = ['/>/about', '/>/pricing', '/about>/signup', '/pricing>/', '/pricing>/signup', '/signup>/', '/>/contact', '/>/menu'].sort();
assert.deepEqual(await edgesNow(), FIXTURE_EDGES, 'arrows follow the links found in the page files, a shared footer link once');
assert.equal(await page.locator('[data-testid=canvas-frame][data-key$="::tablet"]').count(), 0, 'one card per page until a device is asked for');
assert.equal(await page.locator('[data-testid=canvas-frame][data-key$="::phone"]').count(), 0);
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-frame]')].filter((f) => f.querySelector('.manual') === null).every((f) => f.getAttribute('data-snap') === 'true'), undefined, { timeout: 60_000 });
await page.locator('[data-testid=canvas-fit]').click();
await page.waitForTimeout(800);

const xOf = async (route: string) => (await page.locator(`[data-testid=canvas-frame][data-key="${route}::desktop"]`).boundingBox())!.x;
assert.ok((await xOf('/')) < (await xOf('/pricing')), 'the home page is left of the pages it links to');
assert.ok((await xOf('/pricing')) < (await xOf('/signup')), 'and those are left of the pages they link to');
assert.equal(await page.locator('[data-testid=canvas-comment]').count(), 0, 'no comment button until a page is hovered');
await shot('5-flows-depth-layout');

assert.ok((await page.locator('[data-testid=flow-dot]').count()) >= FIXTURE_EDGES.length, 'a dot where each arrow starts');
const homeToPricing = page.locator('[data-testid=flow-arrow][data-edge="/>/pricing"]');
await homeToPricing.waitFor({ state: 'attached' });
await shot('6-element-arrows');

const dots = page.locator('[data-testid=flow-dot]');
const index = (await edgesNowInOrder()).indexOf('/>/pricing');
await dots.nth(index).hover();
await page.locator('[data-testid=flow-source]').waitFor();
await page.locator('[data-testid=flow-target]').waitFor();
await shot('7-arrow-hover');
await page.mouse.move(0, 0);

assert.equal(await page.locator('[data-testid=flow-nav]').count(), 1, 'the footer link is one nav arrow');
await dots.nth((await edgesNowInOrder()).indexOf('/>/contact')).click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-nav]').length > 1);
assert.ok((await edgesNow()).includes('/about>/contact'), 'opening the nav draws the link from every page');
await dots.nth((await edgesNowInOrder()).indexOf('/>/contact')).click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-nav]').length === 1);

const chip = page.locator('[data-testid=canvas-row]', { hasText: '/menu' }).locator('[data-testid=canvas-chip]');
await chip.waitFor();
await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=canvas-row]')].some((r) => r.textContent?.includes('/menu') && /\d+ states · \d+ branch/.test(r.textContent)), undefined, { timeout: 60_000 });
assert.equal(await page.locator('[data-testid=canvas-frame][data-key*="::state:"]').count(), 0, 'nothing is shown under a page until its chip is opened');
assert.equal(await page.locator('[data-testid=canvas-frame][data-key*="::branch:"]').count(), 0);
await page.locator('[data-testid=canvas-fit]').click();
await shot('8-state-chip');

const percent = async () => parseInt(await page.locator('[data-testid=canvas-percent]').innerText());
const fitPercent = await percent();
await chip.click();
await page.waitForTimeout(800);
const zoomedPercent = await percent();
assert.ok(zoomedPercent > fitPercent, `opening a chip zooms in: ${fitPercent}% to ${zoomedPercent}%`);
await page.locator('[data-testid=canvas-frame][data-key="/menu::state:loading"]').waitFor();
for (const kind of ['loading', 'error', 'not-found']) {
  await page.locator(`[data-testid=canvas-frame][data-key="/menu::state:${kind}"]`).waitFor();
}
assert.equal(await page.locator('[data-testid=canvas-frame][data-key*="/::state:"]').count(), 0, 'only the opened page grows');
const branchKeys = await page.locator('[data-testid=canvas-frame][data-key^="/menu::branch:"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-key')));
assert.ok(branchKeys.length >= 3, `a menu, its submenu and a modal: ${branchKeys}`);
for (const kind of ['loading', 'error', 'not-found']) {
  await page.waitForFunction((key) => document.querySelector(`[data-testid=canvas-frame][data-key="${key}"]`)?.getAttribute('data-snap') === 'true', `/menu::state:${kind}`, { timeout: 90_000 });
}
await page.waitForTimeout(800);
await shot('12-zoom-opened');
assert.ok((await edgesNow()).some((e) => e?.startsWith('/menu>/menu::branch:')), 'an arrow runs from the page to each menu it opens');
await page.locator('[data-testid=canvas-fit]').click();
await shot('9-state-tree-expanded');

const submenu = page.locator('[data-testid=canvas-frame][data-key^="/menu::branch:"]').nth(1);
const box = (await submenu.boundingBox())!;
const ZOOM_TARGET = 30;
await page.mouse.move(box.x + box.width / 2, box.y);
await page.keyboard.down('Control');
for (let i = 0; i < 60 && parseInt(await page.locator('[data-testid=canvas-percent]').innerText()) < ZOOM_TARGET; i++) {
  await page.mouse.wheel(0, -40);
  await page.waitForTimeout(40);
}
await page.keyboard.up('Control');
await page.waitForTimeout(1500);
await shot('10-menu-submenu');
await page.locator('[data-testid=canvas-fit]').click();
await chip.click();
await page.waitForTimeout(800);
assert.ok(Math.abs((await percent()) - fitPercent) <= 2, `folding returns to the view before: ${fitPercent}% and ${await percent()}%`);
await page.locator('[data-testid=canvas-expand-all]').click();
await page.waitForTimeout(800);
const everyPercent = await percent();
assert.ok(everyPercent < zoomedPercent, `expand all fits everything: ${everyPercent}% below ${zoomedPercent}%`);
assert.ok((await page.locator('[data-testid=canvas-frame][data-key*="::state:"]').count()) > 3, 'expand all opens every page');
await page.locator('[data-testid=canvas-expand-all]').click();
assert.equal(await page.locator('[data-testid=canvas-frame][data-key*="::state:"]').count(), 0, 'and folds them again');

const lost = page.locator('[data-testid=canvas-row]', { hasText: 'feega-not-found' });
if ((await lost.count()) > 0) {
  await lost.hover();
  await page.locator('[data-testid=canvas-tools]').waitFor();
  assert.equal(await page.locator('[data-testid=canvas-comment]').count(), 0, 'no comment button on the not found page');
}
await page.locator('[data-testid=canvas-frame][data-key="/pricing::desktop"]').hover();
await page.locator('[data-testid=canvas-comment]').waitFor();
await page.locator('[data-testid=canvas-row]', { hasText: '/pricing' }).locator('[data-testid=canvas-device][data-size=phone]').click();
await page.locator('[data-testid=canvas-frame][data-key="/pricing::phone"]').waitFor();
await page.locator('[data-testid=canvas-row]', { hasText: '/pricing' }).locator('[data-testid=canvas-device][data-size=phone]').click();
await page.locator('[data-testid=canvas-frame][data-key="/pricing::phone"]').waitFor({ state: 'detached' });
await shot('1-flows-canvas');

await page.locator('[data-testid=canvas-row]', { hasText: '/pricing' }).hover();
await page.locator('[data-testid=canvas-row]', { hasText: '/pricing' }).locator('[data-testid=canvas-comment]').click();
await page.locator('[data-testid=comment-composer]').waitFor();
assert.match(await page.locator('[data-testid=comment-composer]').innerText(), /Page \/pricing/, 'the composer names the page');
await page.locator('[data-testid=comment-input]').fill('Pricing page needs the annual toggle copy');
await page.locator('[data-testid=comment-send]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=comment-thread]').length === 1);
assert.equal(stored[0].sourceFile, 'src/routes/pricing/+page.svelte', 'a canvas comment keeps the page file');
assert.equal(await page.locator('[data-testid=pages-canvas]').count(), 0, 'commenting opens the page');
await page.waitForTimeout(SETTLE_MS);

await panel.pickAt('.lead');
await page.waitForTimeout(400);
await page.locator('[data-testid=comment-start]').click();
await page.locator('[data-testid=comment-input]').fill('Say what one plan includes. Titles stay under six words.');
await page.locator('[data-testid=comment-send]').click();
await page.locator('[data-testid=comment-pin]').first().waitFor({ timeout: 10_000 });
assert.equal(stored[1].sourceFile, 'src/routes/pricing/+page.svelte', 'the element comment keeps file');
assert.equal(stored[1].sourceLine, 1, 'and line');
assert.equal(stored[1].selector, 'p.lead', 'and element');
await shot('2-comment-pinned-on-element');

await page.locator('[data-testid=comment-send-agent]').nth(1).scrollIntoViewIfNeeded();
await shot('3-comment-send-to-agent');

await page.locator('[data-testid=comment-resolve]').nth(1).click();
await page.locator('[data-testid=comment-rule]').check();
await shot('4-save-as-design-rule');
await page.locator('[data-testid=comment-resolve-confirm]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=comment-thread]').length === 1);
const rules = readFileSync(join(root, 'DESIGN.md'), 'utf8');
assert.equal(rules, '# Design rules\n\n- Say what one plan includes. Titles stay under six words. (src/routes/pricing/+page.svelte:1)\n', 'the rule line is in DESIGN.md');
await page.waitForTimeout(500);
await page.locator('[data-testid=checks-button]').click();
await page.locator('[data-testid=checks-popover]').waitFor();
assert.equal((await page.locator('[data-testid=checks-popover]').innerText()).includes('DESIGN.md'), false, 'the DESIGN.md check passes');
await page.keyboard.press('Escape');

await panel.close();
