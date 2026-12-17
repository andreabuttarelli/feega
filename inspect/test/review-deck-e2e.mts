import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';
import { saveSignals } from '../src/host/signals/signal-store.ts';
import { openPanel } from './harness.mts';

const PAGE = 'src/routes/+page.svelte';
const OLD_TITLE = 'Plan your launch in an afternoon';
const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/review-deck');
const HOUR_MS = 3_600_000;
mkdirSync(SHOTS, { recursive: true });

const ROOT = join(process.env.TMPDIR ?? tmpdir(), `review-deck-${process.pid}`);
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), ROOT, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(ROOT, 'node_modules'));

writeFileSync(join(ROOT, 'svelte.config.js'), 'export default { kit: {} };\n');

const source = readFileSync(join(ROOT, PAGE), 'utf8');
const ago = (hours: number) => new Date(Date.now() - hours * HOUR_MS).toISOString();

async function offer(id: string, agent: string, line: string, title: string, fingerprint?: string, routes = ['/'], state = ProposalState.Ready, hours = 0.2) {
  const made = await createVariant(ROOT, { name: id, routes });
  await writeOverride(ROOT, made.id, PAGE, source.replace(OLD_TITLE, title));
  await saveProposal(ROOT, { id, agent, project: 'site', route: routes[0], line, variant: made.id, signal: { kind: 'manual', fingerprint: fingerprint ?? made.id }, state, at: ago(hours), decidedAt: state === ProposalState.Ready ? undefined : ago(hours / 2) });
}

await offer('d1', 'Designer', 'Tightened the hero spacing', 'Plan it in minutes', undefined, ['/'], ProposalState.Accepted, 3);
await offer('d2', 'Designer', 'Swapped the CTA colour', 'Ship on Friday', undefined, ['/'], ProposalState.Discarded, 2);
await offer('d3', 'SEO', 'Rewrote the page title', 'Launch in an afternoon', undefined, ['/'], ProposalState.Accepted, 1);
await saveSignals(ROOT, { baseline: null, requested: [], pending: [{ agent: 'SEO', signal: { kind: 'broken-flow', project: 'site', route: '/pricing', fingerprint: 'f1' } }, { agent: 'Designer', signal: { kind: 'design-drift', project: 'site', route: '/', fingerprint: 'f2' } }] });

const panel = await openPanel(ROOT);
const { page } = panel;
page.setDefaultTimeout(60_000);
await panel.frame.locator('h1').waitFor();

await page.locator('[data-testid=review-empty]').waitFor();
await page.screenshot({ path: join(SHOTS, '03-empty.png') });

await offer('p1', 'Designer', 'Shortened the hero title to fit one line', 'Plan it in minutes');
await offer('p2', 'Designer', 'Bolder hero title', 'Launch faster', 'hero-title');
await offer('p3', 'Designer', 'Calmer hero title', 'Launch, calmly', 'hero-title');
await offer('p4', 'SEO', 'Rewrote title across two pages', 'Launch in an afternoon', undefined, ['/', '/about']);

await page.locator('[data-testid=review-card].front').waitFor();
assert.equal(await page.locator('[data-testid=review-count]').innerText(), '3');
await page.waitForTimeout(3500);
await page.screenshot({ path: join(SHOTS, '01-deck.png') });

await page.locator('[data-testid=review-hold]').dispatchEvent('pointerdown');
await page.waitForTimeout(400);
assert.equal(await page.locator('[data-testid=review-which]').innerText(), 'Before');
await page.screenshot({ path: join(SHOTS, '04-before.png') });
await page.locator('[data-testid=review-hold]').dispatchEvent('pointerup');

const card = page.locator('[data-testid=review-card].front');
const box = (await card.boundingBox())!;
await page.mouse.move(box.x + box.width / 2, box.y + 60);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2 + 70, box.y + 60, { steps: 6 });
await page.waitForTimeout(150);
await page.screenshot({ path: join(SHOTS, '02-drag.png') });
await page.mouse.move(box.x + box.width / 2 + 160, box.y + 60, { steps: 6 });
await page.mouse.up();
await page.waitForTimeout(700);
await page.locator('[data-testid=review-undo]').waitFor();
await page.screenshot({ path: join(SHOTS, '05-after-swipe.png') });

await page.locator('[data-testid=review-undo]').click();
await page.waitForFunction(() => document.querySelector('[data-testid=review-count]')?.textContent === '3');

await page.locator('[data-testid=review-deck]').focus();
await page.keyboard.press('ArrowRight');
await page.waitForFunction(() => !document.querySelector('[data-testid=review-undo]') && document.querySelector('[data-testid=review-count]')?.textContent === '2', null, { timeout: 40_000 });
assert.match(readFileSync(join(ROOT, PAGE), 'utf8'), /Plan it in minutes/);
await page.screenshot({ path: join(SHOTS, '06-accepted.png') });

await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(500);
await page.keyboard.press('ArrowLeft');
await page.locator('[data-testid=review-empty]').waitFor({ timeout: 20_000 });
await page.waitForTimeout(800);
await page.screenshot({ path: join(SHOTS, '07-empty-after.png') });

console.log('review-deck: ok');
await panel.close();
process.exit(0);
