import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';
import { openPanel, pageMenu } from './harness.mts';

const PAGE = 'src/routes/+page.svelte';
const OLD_TITLE = 'Plan your launch in an afternoon';
const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/proposals');
mkdirSync(SHOTS, { recursive: true });

const ROOT = join(process.env.TMPDIR ?? tmpdir(), `proposals-${process.pid}`);
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), ROOT, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(ROOT, 'node_modules'));

const offer = async (id: string, name: string, line: string, title: string) => {
  const made = await createVariant(ROOT, { name, routes: ['/'] });
  await writeOverride(ROOT, made.id, PAGE, readFileSync(join(ROOT, PAGE), 'utf8').replace(OLD_TITLE, title));
  await saveProposal(ROOT, { id, agent: 'Designer', project: 'site', route: '/', line, variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: new Date().toISOString() });
};

const panel = await openPanel(ROOT);
const { page } = panel;
page.setDefaultTimeout(60_000);
await panel.frame.locator('h1').waitFor();

await page.locator('[data-testid=page-more]').click();
await page.locator('[data-testid=page-state]').waitFor();
assert.equal(await page.locator('[data-testid=proposals-pill]').count(), 0, 'an empty inbox is not shown');
await page.keyboard.press('Escape');

await offer('p1', 'Shorter title', 'Shortened the hero title to fit one line', 'Plan it in minutes');
await offer('p2', 'Bolder title', 'Made the hero title punchier', 'Launch faster');
await page.locator('[data-testid=page-more]').click();
await page.locator('[data-testid=proposals-pill]').waitFor();
assert.equal(await page.locator('[data-testid=proposals-count]').innerText(), '2');
await page.locator('[data-testid=proposals-pill]').click();
await page.locator('[data-testid=proposal-row]').first().waitFor();
await page.screenshot({ path: join(SHOTS, '01-inbox.png') });

await page.keyboard.press('Escape');
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=canvas-proposal-dot]').first().waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: join(SHOTS, '05-flows-dot.png') });
await page.locator('[data-testid=design-mode]').click();
await pageMenu(page, 'proposals-pill');
await page.locator('[data-testid=proposal-open]').first().click();
await page.locator('[data-testid=page-more].customised').waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: join(SHOTS, '02-open.png') });

await pageMenu(page, 'proposals-pill');
await page.locator('[data-testid=proposal-accept]').first().click();
await pageMenu(page, 'proposals-pill');
await page.waitForFunction(() => document.querySelector('[data-testid=proposals-count]')?.textContent === '1');
await page.keyboard.press('Escape');
assert.match(readFileSync(join(ROOT, PAGE), 'utf8'), /Plan it in minutes/);
await page.screenshot({ path: join(SHOTS, '03-accepted.png') });

await pageMenu(page, 'proposals-pill');
await page.locator('[data-testid=proposal-discard]').first().click();
await page.locator('[data-testid=page-more]').click();
await page.locator('[data-testid=page-state]').waitFor();
assert.equal(await page.locator('[data-testid=proposals-pill]').count(), 0);
await page.keyboard.press('Escape');
assert.doesNotMatch(readFileSync(join(ROOT, PAGE), 'utf8'), /Launch faster/);
await page.screenshot({ path: join(SHOTS, '04-empty.png') });

console.log('proposals: ok');
await panel.close();
process.exit(0);
