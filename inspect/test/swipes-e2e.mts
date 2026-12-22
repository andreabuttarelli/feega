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
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'swipes-e2e-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');

const made = await createVariant(root, { name: 'p1', routes: ['/'] });
await writeOverride(root, made.id, PAGE, readFileSync(join(root, PAGE), 'utf8').replace(OLD_TITLE, NEW_TITLE));
await saveProposal(root, { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Shortened the hero title to fit one line', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: new Date().toISOString() });

const checkout: Flow = {
  name: 'checkout',
  slug: 'checkout',
  start: '/',
  viewport: { w: 1280, h: 800 },
  steps: [{ url: '/', kind: StepKind.Click, label: "Click 'Pay'", src: null, box: null, image: 'checkout/01.webp' }],
  findings: [
    { step: 0, kind: AgentProblemKind.UnlabelledControl, message: 'The pay button has no name for screen readers' },
    { step: 0, kind: AgentProblemKind.NoFeedback, message: 'Nothing changes after pressing pay' }
  ]
};
mkdirSync(join(root, '.feega/flows'), { recursive: true });
writeFileSync(join(root, '.feega/flows/checkout.json'), serializeFlow(checkout));

const idleAgent: OpenAgent = async () => {
  const session: AgentSession = {
    id: 'fake',
    resumed: false,
    images: true,
    send: async () => undefined,
    cancel: async () => undefined,
    answer: () => undefined,
    setMode: async () => undefined,
    setConfig: async () => undefined,
    close: () => undefined
  };

  return session;
};

const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: idleAgent });
const { page } = panel;
page.setDefaultTimeout(30_000);
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(SETTLE_MS);

const badge = () => page.locator('[data-testid=swipe-badge]').innerText();
const top = () => page.locator('[data-testid=swipe-card] h3').innerText();
const file = () => readFileSync(join(root, PAGE), 'utf8');
const until = async (done: () => boolean) => {
  for (let waited = 0; !done() && waited < 20_000; waited += 200) {
    await page.waitForTimeout(200);
  }
};
const next = async (before: string) => page.waitForFunction((was) => document.querySelector('[data-testid=swipe-card] h3')?.textContent !== was, before);

await page.locator('[data-testid=swipe-badge]').waitFor();
assert.equal(await badge(), '3', 'the rail counts the same deck the place shows');
await page.locator('[data-testid=rail-swipe]').click();
await page.locator('[data-testid=swipes-place]').waitFor();
await page.screenshot({ path: join(SHOTS, '01-deck.png') });

const first = await top();
assert.match(first, /pay button|pressing pay/i, 'a broken thing comes first');
await page.locator('[data-testid=swipe-yes]').click();
await next(first);
assert.equal(panel.swipeTasks.length, 1, 'a yes on a problem asks the agent once');
assert.match(panel.swipeTasks[0], /pay/i);

const second = await top();
await page.locator('[data-testid=swipe-no]').click();
await next(second);
await page.locator('[data-testid=swipe-undo]').click();
await page.waitForFunction((was) => document.querySelector('[data-testid=swipe-card] h3')?.textContent === was, second);
assert.equal(await top(), second, 'undo of a no brings the card back');
await page.screenshot({ path: join(SHOTS, '02-problem.png') });

await page.locator('[data-testid=swipe-hush]').click();
await page.waitForFunction((was) => document.querySelector('[data-testid=swipe-card] h3')?.textContent !== was, second);
assert.equal(await badge(), '1', 'a hushed agent leaves the deck');

const change = await top();
assert.equal(file().includes(OLD_TITLE), true);
await page.locator('[data-testid=swipe-yes]').click();
await page.waitForFunction(() => document.querySelector('[data-testid=swipes-empty]') !== null);
await until(() => file().includes(NEW_TITLE));
assert.equal(file().includes(NEW_TITLE), true, 'a yes changes the real file');
await page.screenshot({ path: join(SHOTS, '03-empty.png') });

await page.locator('[data-testid=swipe-undo]').click();
await page.waitForFunction((was) => document.querySelector('[data-testid=swipe-card] h3')?.textContent === was, change);
assert.equal(file().includes(OLD_TITLE), true, 'undo puts the file back');
assert.equal(file().includes(NEW_TITLE), false);

await page.locator('[data-testid=swipe-no]').click();
await page.waitForFunction(() => document.querySelector('[data-testid=swipes-empty]') !== null);
await page.locator('[data-testid=swipe-undo]').click();
await page.waitForFunction((was) => document.querySelector('[data-testid=swipe-card] h3')?.textContent === was, change);
assert.equal(file().includes(OLD_TITLE), true, 'a no leaves the file alone');

console.log('swipes: ok', SHOTS);
await panel.close();
process.exit(0);
