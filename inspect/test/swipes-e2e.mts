import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { AgentProblemKind, StepKind, serializeFlow, type Flow } from '../src/host/flow-record.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';
import { AgentEventKind, type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { DARK, openPanel } from './harness.mts';

const PAGE = 'src/routes/+page.svelte';
const OLD_TITLE = 'Plan your launch in an afternoon';
const NEW_TITLE = 'Plan it in minutes';
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/swipes');
const SETTLE_MS = 6000;
const SLIDE_WAIT_MS = 600;
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'swipes-e2e-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');

const made = await createVariant(root, { name: 'p1', routes: ['/'] });
await writeOverride(root, made.id, PAGE, readFileSync(join(root, PAGE), 'utf8').replace(OLD_TITLE, NEW_TITLE));
await saveProposal(root, { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Shorten the hero title to fit one line', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: new Date().toISOString() });

const checkout: Flow = {
  name: 'checkout',
  slug: 'checkout',
  start: '/',
  viewport: { w: 1280, h: 800 },
  steps: [{ url: '/', kind: StepKind.Click, label: "Click 'Pay'", src: null, box: { x: 0.28, y: 0.74, w: 0.12, h: 0.07 }, image: 'checkout/01.webp' }],
  findings: [{ step: 0, kind: AgentProblemKind.UnlabelledControl, message: 'The pay button has no name for screen readers', suggestion: 'Add an aria-label to the button.', route: '/' }]
};
mkdirSync(join(root, '.feega/flows'), { recursive: true });
writeFileSync(join(root, '.feega/flows/checkout.json'), serializeFlow(checkout));

const idleAgent: OpenAgent = async () => {
  const session: AgentSession = {
    id: 'fake',
    resumed: false,
    images: true,
    send: async () => {
      void AgentEventKind;
    },
    cancel: async () => undefined,
    answer: () => undefined,
    setMode: async () => undefined,
    setConfig: async () => undefined,
    close: () => undefined
  };

  return session;
};

const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: idleAgent }, { attach: process.env.LANDING_URL });
const { page } = panel;
page.setDefaultTimeout(30_000);
await page.setViewportSize({ width: 1440, height: 900 });

(panel.swipeRuns as unknown[]).push({ id: 'r1', chat: null, agent: 'Designer', branch: 'feega/pricing', prompt: 'Make the pricing page', status: 'review', summary: 'Rebuilt the pricing page with three plans and one clear button each.', plan: [], files: [{ path: 'src/routes/+page.svelte', kind: 'modified', diff: { path: 'src/routes/+page.svelte', added: 1, removed: 1, hunks: [{ lines: [{ kind: 'context', old: 1, now: 1, text: '<h1>' }, { kind: 'removed', old: 2, now: null, text: 'Plan your launch in an afternoon' }, { kind: 'added', old: null, now: 2, text: 'Plan it in minutes' }] }] } }, { path: 'src/lib/Plans.svelte', kind: 'added', diff: { path: 'src/lib/Plans.svelte', added: 1, removed: 0, hunks: [{ lines: [{ kind: 'added', old: null, now: 1, text: '<section class="plans"></section>' }] }] } }], conflicts: [], note: null, pr: null });
(panel.swipeOffers as unknown[]).push({ id: 'o1', agent: 'Developer', text: 'Shall I fix the 3 broken links I found?', askedAt: Date.now(), starter: 'fixes', findings: [{ key: 'k1', text: 'The Pricing link in the footer leads to a 404', route: '/' }, { key: 'k2', text: 'The Docs link in the header leads to a 404', route: '/' }], tokens: 1200, delivered: true, open: true });
await panel.swipeOutbox.prepare({ app: 'gmail', title: 'Answer Maya about team plans', to: 'maya@northwind.studio', subject: 'Re: team plans', body: 'Hi Maya,\n\nThe Team plan covers unlimited projects and shared tokens. I can set up a call on Thursday if that helps.\n\nBest,\nAndrea', agent: 'Writer' } as never);
await page.waitForTimeout(SETTLE_MS);

const leftCount = async () => Number((await page.locator('[data-testid=review-count]').innerText()).split(' ')[0]);
const badge = () => page.locator('[data-testid=swipe-badge]').innerText();
const top = () => page.locator('[data-testid=review-line]').innerText();
const file = () => readFileSync(join(root, PAGE), 'utf8');
const until = async (done: () => boolean) => {
  for (let waited = 0; !done() && waited < 20_000; waited += 200) {
    await page.waitForTimeout(200);
  }
};
const changed = (was: string) => page.waitForFunction((before) => document.querySelector('[data-testid=review-line]')?.textContent !== before, was);
const shot = async (name: string) => {
  await page.waitForTimeout(SLIDE_WAIT_MS);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await page.locator('[data-testid=swipe-badge]').waitFor();
await page.waitForFunction(() => document.querySelector('[data-testid=swipe-badge]')?.textContent === '5', undefined, { timeout: 30_000 });
assert.equal(await badge(), '5', 'the rail counts the same deck the dialog shows');
await page.locator('[data-testid=rail-swipe]').click();
await page.locator('[data-testid=review-deck]').waitFor();
assert.match(await page.locator('[data-testid=review-count]').innerText(), /5 left/);

const kinds: string[] = [];
for (let seen = 0; seen < 5; seen += 1) {
  const kind = (await page.locator('[data-testid=review-card]').getAttribute('data-kind')) ?? 'none';
  kinds.push(kind);
  if (kind === 'page-change') {
    await page.waitForTimeout(4000);
  }
  await shot(`${String(seen + 1).padStart(2, '0')}-${kind}`);
  if (seen < 4) {
    const was = await top();
    await page.locator('[data-testid=review-later]').click();
    await changed(was);
  }
}
assert.deepEqual([...kinds].sort(), ['agent-work', 'offer', 'outside', 'page-change', 'problem']);

while ((await page.locator('[data-testid=review-card]').getAttribute('data-kind')) !== 'problem') {
  const was = await top();
  await page.locator('[data-testid=review-later]').click();
  await changed(was);
}
const first = await top();
const leftBefore = await leftCount();
await page.locator('[data-testid=review-accept]').click();
await changed(first);
assert.equal(await leftCount(), leftBefore - 1, 'a yes takes one off the count');
assert.equal(panel.swipeTasks.length, 1, 'a yes on a problem asks the agent once');

const goTo = async (kind: string) => {
  for (let guard = 0; guard < 8; guard += 1) {
    if ((await page.locator('[data-testid=review-card]').getAttribute('data-kind')) === kind) {
      return;
    }
    const was = await top();
    await page.locator('[data-testid=review-later]').click();
    await changed(was);
  }
};

await goTo('agent-work');
await page.locator('[data-testid=review-files]').click();
await shot('07-run-diff');
await page.locator('[data-testid=review-files]').click();
const grip = (await page.locator('[data-testid=review-card]').boundingBox()) as { x: number; y: number };
await page.mouse.move(grip.x + 250, grip.y + 60);
await page.mouse.down();
await page.mouse.move(grip.x + 430, grip.y + 60, { steps: 6 });
await shot('08-drag-apply');
await page.mouse.move(grip.x + 250, grip.y + 60, { steps: 6 });
await page.mouse.up();

await goTo('offer');
const countBefore = await page.locator('[data-testid=review-count]').innerText();
await page.locator('[data-testid=review-face]').click({ button: 'right' });
await page.locator('[data-testid=swipe-hush]').click();
await page.waitForFunction((was) => document.querySelector('[data-testid=review-count]')?.textContent !== was, countBefore);

await goTo('page-change');
assert.equal(file().includes(OLD_TITLE), true);
await page.locator('[data-testid=review-accept]').click();
await until(() => file().includes(NEW_TITLE));
assert.equal(file().includes(NEW_TITLE), true, 'a yes changes the real file');
await page.locator('[data-testid=review-undo]').click();
await until(() => file().includes(OLD_TITLE));
assert.equal(file().includes(OLD_TITLE), true, 'undo puts the file back');

const leftOnPage = await leftCount();
await page.locator('[data-testid=review-discard]').click();
await page.waitForFunction((was) => Number(document.querySelector('[data-testid=review-count]')?.textContent?.split(' ')[0] ?? was) !== was || !document.querySelector('[data-testid=review-count]'), leftOnPage);
await page.locator('[data-testid=review-undo]').click();
await page.locator('[data-testid=review-accept]').waitFor();
assert.equal(file().includes(OLD_TITLE), true, 'a no leaves the file alone');

for (let guard = 0; guard < 6 && (await page.locator('[data-testid=review-discard]').count()) > 0; guard += 1) {
  await page.locator('[data-testid=review-discard]').click({ timeout: 2000 }).catch(() => undefined);
  await page.waitForTimeout(700);
}
await page.locator('[data-testid=review-empty-line]').waitFor();
await shot('06-empty');

console.log('swipes: ok', SHOTS);
await panel.close();
process.exit(0);
