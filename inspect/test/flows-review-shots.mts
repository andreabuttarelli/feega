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
write('src/routes/+page.svelte', '<main><h1>Northwind</h1><p class="lead">Plan your launch in an afternoon.</p><a href="/pricing">Pricing</a> <a href="/about">About</a></main>');
write('src/routes/pricing/+page.svelte', '<main><h1>Pricing</h1><p class="lead">One plan for every team.</p><a href="/signup">Start now</a> <a href="/">Home</a></main>');
write('src/routes/signup/+page.svelte', '<main><h1>Sign up</h1><a href="/">Home</a></main>');
write('src/routes/about/+page.svelte', '<main><h1>About</h1><a href="/signup">Join us</a></main>');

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
const edges = await page.locator('[data-testid=flow-arrow]').evaluateAll((els) => els.map((el) => el.getAttribute('data-edge')).sort());
assert.deepEqual(edges, ['/>/about', '/>/pricing', '/about>/signup', '/pricing>/', '/pricing>/signup', '/signup>/'].sort(), 'arrows follow the links found in the page files');
await page.locator('[data-testid=canvas-fit]').click();
await shot('1-flows-canvas');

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
