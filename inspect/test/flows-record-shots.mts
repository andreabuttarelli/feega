import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CloudComment } from '../src/host/cloud-api.ts';
import type { CommentsCloud } from '../src/host/comments.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SITE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const STEP_PAUSE_MS = 1800;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'flows-record-'));
cpSync(SITE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const write = (file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

const CSS = `
:global(body){margin:0;font-family:Inter,system-ui,sans-serif;background:#0b1020;color:#e8ecf7}
:global(a){color:inherit;text-decoration:none}
header{display:flex;align-items:center;gap:32px;padding:28px 64px;border-bottom:1px solid #222a44;font-size:22px}
header b{font-size:28px;margin-right:auto}
.cta{background:#ff6a1a;color:#fff;padding:14px 28px;border-radius:12px;border:0;font-size:22px;display:inline-block}
.hero{padding:120px 64px;font-size:30px}
.hero h1{font-size:96px;margin:0 0 24px;letter-spacing:-3px}
form{display:grid;gap:20px;max-width:560px;padding:0 64px}
input{padding:16px;border-radius:12px;border:1px solid #2c3558;background:#151c36;color:#fff;font-size:22px}
`;
write('src/routes/+layout.svelte', `<script>\n  let { children } = $props();\n</script>\n<header><b>Northwind</b><a href="/">Home</a></header>\n{@render children()}\n<style>${CSS}</style>`);
write('src/routes/+page.svelte', `<section class="hero"><h1>Launch in an afternoon</h1><p>Plan, ship and grow from one place.</p><a class="cta" href="/signup">Get started</a></section><style>${CSS}</style>`);
write('src/routes/signup/+page.svelte', `<script>\n  import { goto } from '$app/navigation';\n</script>\n<section class="hero"><h1>Create your account</h1></section>\n<form onsubmit={(e) => { e.preventDefault(); goto('/welcome'); }}>\n  <input name="company" aria-label="Company" placeholder="Company" />\n  <button class="cta" type="submit">Create account</button>\n</form>\n<style>${CSS}</style>`);
write('src/routes/welcome/+page.svelte', `<section class="hero"><h1>Welcome aboard</h1><p>Your workspace is ready.</p></section><style>${CSS}</style>`);

const stored: CloudComment[] = [];
const cloud: CommentsCloud = {
  sessionId: () => 's1',
  api: {
    comments: async () => [...stored],
    addComment: async (id, draft) => {
      const made: CloudComment = { id: `c${stored.length + 1}`, sessionId: id, authorId: 'u1', authorName: 'Ada', createdAt: new Date(Date.now() + stored.length * 1000).toISOString(), resolvedAt: null, resolvedBy: null, ...draft, parentId: draft.parentId ?? null };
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
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await page.evaluate(() => window.postMessage({ kind: 'share', state: 'live', available: true, name: 'Ada', visibility: 'link', orgSharing: false, teamUrl: '', url: 'https://x.test/s1', visitors: [], notice: false }, '*'));
await page.setViewportSize({ width: 1600, height: 1000 });
const app = page.frameLocator('[data-testid=app-frame]');
const flowsDir = join(root, '.feega/flows');

await app.getByText('Get started').waitFor({ timeout: 30_000 });
await page.waitForTimeout(SETTLE_MS);
assert.equal(await page.locator('[data-testid=canvas-open-pages]').count(), 0, 'the Pages panel has no Open flows button');
const link = (await app.getByText('Get started').boundingBox())!;
await page.mouse.click(link.x + link.width / 2, link.y + link.height / 2, { button: 'right' });
await page.getByText('Show in flows').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-source]').length === 1, undefined, { timeout: 30_000 });
assert.equal(await page.locator('[data-testid=canvas-record-first]').count(), 1, 'no flow yet: one button to record the first');
assert.deepEqual((await page.locator('[data-testid=editor-modes] button').allInnerTexts()).map((t) => t.trim()), ['Design', 'Flows', 'CMS'], 'the switch reads Design, Flows, CMS');
assert.equal(await page.locator('[data-testid=flows-mode]').getAttribute('aria-checked'), 'true', 'Flows is selected in the switch');
assert.equal(await page.locator('[data-testid=editor-modes] svg').count(), 0, 'the switch is text only');
const switchBox = (await page.locator('[data-testid=editor-modes]').boundingBox())!;
const toolbarBox = (await page.locator('[data-testid=toolbar]').boundingBox())!;
assert.ok(toolbarBox.height >= switchBox.height, 'the toolbar keeps its height in Flows, so the switch is not cut off');
assert.ok(switchBox.y >= toolbarBox.y && switchBox.y + switchBox.height <= toolbarBox.y + toolbarBox.height, 'the switch sits inside the toolbar');
assert.equal(await page.locator('[data-testid=view-tabs]').count(), 0, 'no tab row for Flows');
await page.locator('[data-testid=pages-canvas]').click({ position: { x: 6, y: 400 } });
await page.keyboard.press('g');
await page.locator('[data-testid=pages-canvas]').waitFor({ state: 'detached' });
await page.locator('main').click({ position: { x: 600, y: 300 }, button: 'right' }).catch(() => undefined);
await page.keyboard.press('Escape');
await page.keyboard.press('g');
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);

await page.locator('[data-testid=canvas-record]').click();
await page.locator('[data-testid=record-bar]').waitFor();
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByText('Get started').click();
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByLabel('Company').fill('Acme');
await page.waitForTimeout(STEP_PAUSE_MS);
await app.getByRole('button', { name: 'Create account' }).click();
await page.waitForTimeout(STEP_PAUSE_MS * 1.5);
assert.match(await page.locator('[data-testid=record-count]').innerText(), /3 steps/, 'a click, typing and a submit');

await page.locator('[data-testid=record-stop]').click();
await page.locator('[data-testid=record-name]').fill('Onboarding');
await page.locator('[data-testid=record-save]').click();

await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-snap]').length === 4, undefined, { timeout: 30_000 });
await page.waitForTimeout(1500);
const landed = (await page.locator('[data-testid=flow-snap]').first().boundingBox())!;
assert.ok(landed.x >= 0 && landed.y >= 0 && landed.x + landed.width <= 1600, 'saving lands on the new row');
assert.equal(await page.locator('[data-testid=canvas-record-first]').count(), 0, 'the button is gone once a flow exists');
const saved = JSON.parse(readFileSync(join(flowsDir, 'onboarding.json'), 'utf8'));
assert.deepEqual(saved.steps.map((s: { kind: string }) => s.kind), ['click', 'input', 'submit', 'navigate']);
assert.deepEqual(saved.steps.map((s: { url: string }) => s.url), ['/', '/signup', '/signup', '/welcome']);
assert.ok(saved.steps.every((s: { src: string | null }, i: number) => i === 3 || s.src?.includes('+')), 'each action points at its source');
assert.deepEqual(readdirSync(join(flowsDir, 'onboarding')).sort(), ['01.webp', '02.webp', '03.webp', '04.webp']);
assert.equal(await page.locator('[data-testid=flow-arrow][data-edge^="onboarding#"]').count(), 3, 'an arrow between each pair of snapshots');

await page.locator('[data-testid=flow-snap]').first().scrollIntoViewIfNeeded().catch(() => undefined);
const focusFlow = async () => {
  await page.locator('[data-testid=canvas-fit]').click();
  const box = (await page.locator('[data-testid=flow-snap]').first().boundingBox())!;
  const last = (await page.locator('[data-testid=flow-snap]').last().boundingBox())!;
  void last;
  await page.mouse.move(box.x + 4, box.y + box.height / 2);
  await page.keyboard.down('Control');
  for (let i = 0; i < 80 && parseInt(await page.locator('[data-testid=canvas-percent]').innerText()) < 42; i++) {
    await page.mouse.wheel(0, -20);
    await page.waitForTimeout(40);
  }
  await page.keyboard.up('Control');
  await page.waitForTimeout(600);
};
await focusFlow();
const shotFlow = async (name: string) => {
  const boxes = [(await page.locator('[data-testid=flow-snap]').first().boundingBox())!, (await page.locator('[data-testid=flow-snap]').last().boundingBox())!];
  for (const note of await page.locator('[data-testid=sticky-note]').all()) {
    boxes.push((await note.boundingBox())!);
  }
  const x = Math.max(Math.min(...boxes.map((b) => b.x)) - 40, 0);
  const y = Math.max(Math.min(...boxes.map((b) => b.y)) - 90, 0);
  const right = Math.max(...boxes.map((b) => b.x + b.width)) + 40;
  const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + 30;
  await page.screenshot({ path: join(SHOTS, `${name}.png`), clip: { x, y, width: Math.min(right - x, 1590), height: Math.min(bottom - y, 990 - y) } });
};
await shotFlow('14-recorded-flow');

await page.locator('[data-testid=canvas-note]').click();
await page.locator('[data-testid=sticky-note]').waitFor();
await page.locator('[data-testid=note-text]').fill('Ask design: should the form validate on blur?');
await page.locator('[data-testid=note-tone]').click();
const note = page.locator('[data-testid=sticky-note]');
const before = (await note.boundingBox())!;
const head = (await page.locator('[data-testid=note-drag]').boundingBox())!;
await page.mouse.move(head.x + head.width / 2, head.y + 4);
await page.mouse.down();
await page.mouse.move(head.x + head.width / 2 + 120, head.y + 4 + 60, { steps: 6 });
await page.mouse.up();
const after = (await note.boundingBox())!;
assert.ok(after.x > before.x + 40, 'the note was dragged');
await page.mouse.move(after.x + after.width / 2, after.y + 6);
await page.mouse.down();
const row = (await page.locator('[data-testid=flow-snap]').first().boundingBox())!;
await page.mouse.move(row.x + 700, row.y - 130, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(800);
const notes = JSON.parse(readFileSync(join(flowsDir, 'notes.json'), 'utf8'));
assert.equal(notes.length, 1);
assert.equal(notes[0].text, 'Ask design: should the form validate on blur?');
assert.equal(notes[0].tone, 'orange');
await shotFlow('15-sticky-notes');

const second = page.locator('[data-testid=flow-snap]').nth(1);
const field = saved.steps[1].rect;
const dragOnSnapshot = async () => {
  const card = (await second.boundingBox())!;
  const unit = card.width / saved.viewport.w;
  const from = { x: card.x + field.x * unit, y: card.y + field.y * unit };
  await page.locator('[data-testid=canvas-snap-comment]').click();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + field.w * unit, from.y + field.h * unit, { steps: 6 });
  await page.mouse.up();
};
await dragOnSnapshot();
await page.locator('[data-testid=comment-composer]').waitFor({ timeout: 15_000 });
assert.match(await page.locator('[data-testid=comment-composer] .target').innerText(), /Type in 'Company'/, 'the composer names the step');
await page.locator('[data-testid=comment-input]').fill('Make this field taller and add a label');
await page.locator('[data-testid=comment-send]').click();
await page.locator('[data-testid=snap-pin]').first().waitFor({ timeout: 15_000 });
assert.equal(await page.locator('[data-testid=snap-pin]').count(), 1, 'a numbered pin on the snapshot');
const snapSelector = JSON.parse(stored[0].selector.slice('snap '.length));
assert.equal(snapSelector.card, 'flow:onboarding#1');
assert.equal(snapSelector.url, '/signup');
assert.ok(snapSelector.rect.w > 100 && snapSelector.rect.h > 20, 'the rectangle is kept in page pixels');
assert.match(stored[0].sourceFile, /\.svelte$/, 'the element under the rectangle is the source');
await page.waitForTimeout(600);
await shotFlow('20-snapshot-comment');
await page.locator('[data-testid=snap-pin]').click();
await page.locator('[data-testid=comment-thread].active').waitFor({ timeout: 10_000 });
await page.locator('[data-testid=comment-thread] .what').first().click();
await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 10_000 });
await page.waitForSelector('[data-testid=pin-layer] .area.on', { timeout: 10_000 });
await page.keyboard.press('g');
await page.locator('[data-testid=comment-thread]').first().waitFor({ timeout: 10_000 });
await page.locator('[data-testid=comment-copy]').click();
await page.waitForTimeout(500);
const payload = panel.copied.at(-1) ?? '';
assert.match(payload, /snapshot: Type in 'Company' \(flow:onboarding#1\)/);
assert.match(payload, /page: \/signup/);
assert.match(payload, /area: x \d+, y \d+, \d+ × \d+ \(page pixels\)/);
assert.match(payload, /source: .*\.svelte:\d+:\d+/);

await page.locator('[data-testid=comment-resolve]').click();
await page.locator('[data-testid=comment-rule]').check();
await page.locator('[data-testid=comment-resolve-confirm]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-testid=snap-pin]').length === 0, undefined, { timeout: 10_000 });
await page.locator('[data-testid=pages-tab]').click();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(2000);
await page.waitForFunction(() => document.querySelectorAll('[data-testid=snap-pin]').length === 0, undefined, { timeout: 10_000 });
await page.locator('[data-testid=flow-replay]').evaluate((el) => (el as HTMLElement).click());
await page.waitForFunction(() => document.querySelector('[data-testid=flow-replay]')?.textContent === 'Replay', undefined, { timeout: 90_000 });
assert.equal(await page.locator('[data-testid=flow-broken]').count(), 0, 'an unchanged page replays cleanly');

write('src/routes/signup/+page.svelte', `<!-- redesigned -->\n<script>\n  import { goto } from '$app/navigation';\n</script>\n<section class="hero"><h1>Create your account</h1></section>\n<form onsubmit={(e) => { e.preventDefault(); goto('/welcome'); }}>\n  <input name="firm" aria-label="Firm" placeholder="Firm" />\n  <div class="cta">Create account</div>\n</form>\n<style>${CSS}</style>`);
await page.waitForTimeout(4000);
await page.locator('[data-testid=flow-replay]').evaluate((el) => (el as HTMLElement).click());
await page.waitForFunction(() => document.querySelectorAll('[data-testid=flow-broken]').length > 0, undefined, { timeout: 90_000 });
assert.equal(await page.locator('[data-testid=flow-snap][data-failed=true]').count(), 1, 'the step that broke is marked');
await page.waitForFunction(() => document.querySelector('[data-testid=flow-replay]')?.textContent === 'Replay');
await page.waitForTimeout(800);
await shotFlow('16-replay-broken-step');
assert.ok(existsSync(join(flowsDir, 'onboarding.json')));
process.exit(0);
