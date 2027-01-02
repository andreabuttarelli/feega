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
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/inbox');
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'inbox-e2e-')));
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
await panel.swipeOutbox.prepare({ app: 'gmail', title: 'Answer Maya about team plans', to: 'maya@example.com', subject: 'Re: team plans', body: 'Hi Maya,\n\nThe Team plan covers unlimited projects and shared tokens. I can set up a call on Thursday if that helps.\n\nBest,\nAndrea', agent: 'Writer' } as never);
const NOTE = { agent: 'Designer', chat: 'c1', title: 'Pick the pricing headline', body: 'The old one wraps to **four lines** on phones.\n\n- *Pay for what you ship*\n- One plan for every team\n\n![Headline on a phone](https://example.com/headline.png)', answers: ['Use the first', 'Use the second'] };
await panel.swipeNotes.post(NOTE);

const at = (id: string) => page.locator(`[data-testid=${id}]`);
const shot = async (name: string) => {
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const until = async (what: string, done: () => boolean | Promise<boolean>) => {
  for (let waited = 0; waited < 20_000; waited += 150) {
    if (await done()) {
      return;
    }
    await page.waitForTimeout(150);
  }
  await shot('failed');
  assert.fail(what);
};
const rows = () => at('inbox-row').count();
const open = async (title: string) => at('inbox-row').filter({ hasText: title }).click();
const file = () => readFileSync(join(root, PAGE), 'utf8');

await until('the rail counts six requests', async () => (await at('rail-inbox').innerText()).includes('6'));
await shot('01-rail');
await at('rail-inbox').click();
await at('inbox-dialog').waitFor();
assert.equal(await rows(), 6);
await open(NOTE.title);
await shot('02-message');
assert.deepEqual(await at('inbox-answer').allInnerTexts(), NOTE.answers);
await page.locator('[data-remote]').waitFor();

await open('Shorten the hero title');
await at('inbox-compare').waitFor();
await page.waitForTimeout(4000);
await shot('03-page-change');

await open('Answer Maya');
await at('inbox-yes').dblclick();
await page.waitForTimeout(400);
assert.equal(await rows(), 6, 'a double click never sends a mail');
await shot('04-mail-asks-first');
if (await at('inbox-cancel').count()) {
  await at('inbox-cancel').click();
}

await open(NOTE.title);
await at('inbox-answer').nth(1).dblclick();
await until('the answered message leaves the list', async () => (await rows()) === 5);
assert.deepEqual(panel.swipeTasks.filter((text) => text.startsWith('c1:')), [`c1: ${NOTE.title}\n\nUse the second`]);

await open('Shall I fix');
await at('inbox-reply').fill('Only the footer one');
await at('inbox-reply').press('Shift+Enter');
await page.keyboard.type('please');
await open('Answer Maya');
await open('Shall I fix');
assert.equal(await at('inbox-reply').inputValue(), 'Only the footer one\nplease', 'the draft stays');
await at('inbox-reply').press('Enter');
await until('the reply is sent', async () => (await at('inbox-note').innerText()).startsWith('Sent'));
assert.equal(await at('inbox-reply').inputValue(), '');
await shot('05-replied');

await open('Shorten the hero title');
await at('inbox-later').click();
await until('later goes last', async () => (await at('inbox-row').last().innerText()).includes('Shorten the hero title'));
await until('later leaves the count', async () => (await at('rail-inbox').innerText()).includes('4'));
await open('Shorten the hero title');
await at('inbox-yes').click();
await until('the change lands in the file', () => file().includes(NEW_TITLE));
await at('inbox-undo').click();
await until('undo puts the file back', () => file().includes(OLD_TITLE));
await until('undo brings the request back', async () => (await rows()) === 5);
await until('the request that came back is open', async () => (await at('inbox-message').innerText()).includes('Shorten the hero title'));
await shot('06-undone');

await page.keyboard.press('Escape');
await until('escape closes', async () => (await at('inbox-dialog').count()) === 0);
await page.keyboard.press('Alt+KeyS');
await at('inbox-dialog').waitFor();
await page.setViewportSize({ width: 390, height: 844 });
await shot('07-narrow');
if (await at('inbox-back').count()) {
  await at('inbox-back').click();
}
await shot('08-narrow-list');
await at('inbox-row').first().click();
await shot('09-narrow-message');
await page.setViewportSize({ width: 1440, height: 900 });
await until('the list is back', async () => (await rows()) === 5);

for (let left = await rows(); left > 0; left -= 1) {
  await at('inbox-row').first().click();
  await at('inbox-no').click();
  await until(`one less than ${left}`, async () => (await rows()) === left - 1);
}
await at('inbox-empty').waitFor();
await shot('10-empty');

const OTHER = { id: 'note:far', agent: 'Writer', chat: 'far-chat', title: 'Send the launch email?', body: 'Draft for 214 beta users.', yes: 'Yes', answers: ['Send it', 'Show me first'], sure: false, undoes: ['no'], at: Date.now() - 60_000, seen: false, later: false, busy: false, failure: null, replies: 0, tries: 0 };
await page.addInitScript((item) => {
  const project = (key: string, name: string, current: boolean, inbox: unknown[]) => ({ key, kind: 'folder', name, status: 'open', working: false, waiting: inbox.length, current, at: 1, icon: null, inbox });
  const state = (inbox: unknown[], awayInbox: unknown[] = [], chats: unknown[] = []) => ({ awayInbox, projects: [project('here', 'site', true, []), project('far', 'web app', false, inbox)], cloud: [], chats, platform: 'darwin', rail: { open: true, width: 264 }, railOpen: true });
  const acts: string[][] = [];
  let heard: (next: unknown) => void = () => undefined;
  const quiet = () => undefined;
  const desk = new Proxy({ state: async () => state([item]), onState: (handle: typeof heard) => (heard = handle), act: (...args: string[]) => acts.push(args) } as Record<string, unknown>, { get: (target, name) => (name in target ? target[name as string] : name === 'foldersOnly' ? undefined : String(name).startsWith('take') ? async () => null : quiet) });
  Object.assign(window, { feegaDesktop: { desk }, farActs: acts, farSays: (inbox: unknown[], away?: unknown[], chats?: unknown[]) => heard(state(inbox, away, chats)) });
}, OTHER);
await page.reload();
await until('a request of another open project is counted', async () => (await at('rail-inbox').first().innerText()).includes('1'));
await shot('11-rail-open');
await at('rail-inbox').first().click();
await at('inbox-answer').nth(1).dblclick();
const far = () => page.evaluate(() => (window as unknown as { farActs: string[][] }).farActs.filter(([act]) => act === 'inbox').map(([, key, ask]) => [key, JSON.parse(ask)]));
assert.deepEqual((await far()).filter(([, ask]) => ask.act === 'reply'), [['far', { act: 'reply', id: 'note:far', text: 'Show me first' }]]);
await at('inbox-problem').waitFor({ timeout: 10_000 });
await shot('12-other-project-silent');
await page.evaluate(() => (window as unknown as { farSays: (inbox: unknown[]) => void }).farSays([]));
await at('inbox-empty').waitFor();

const STUDIO = { id: 'note:studio', agent: 'Designer', chat: 'studio-chat', title: 'Which hero photo goes live?', body: 'Both are cropped and compressed.\n\n- **Desk by the window**\n- **Team at the whiteboard**', yes: 'Yes', answers: ['The desk', 'The team'], sure: false, undoes: ['no'], at: Date.now() - 120_000, seen: false, later: false, busy: false, failure: null, replies: 0, tries: 0 };
const studio = (online: boolean, queued: unknown[] = [], unsent = 0) => [{ computer: 'studio', name: 'Studio Mac', online, projects: [{ key: 'shop', name: 'shop', inbox: [STUDIO] }], queued, unsent }];
const studioChat = { project: 'shop', projectName: 'shop', icon: null, chat: 'studio-chat', title: 'Hero', agent: 'claude', slug: null, face: null, updatedAt: 1, state: 'idle', computer: { id: 'studio', name: 'Studio Mac', online: true, remote: 'studio-chat' } };
const say = (away: unknown[], chats: unknown[] = []) => page.evaluate(([one, two]) => (window as unknown as { farSays: (inbox: unknown[], away: unknown[], chats: unknown[]) => void }).farSays([], one, two), [away, chats]);
const sent = () => page.evaluate(() => (window as unknown as { farActs: string[][] }).farActs.filter(([act]) => act === 'away-inbox').map(([, key, ask]) => [key, JSON.parse(ask)]));

await at('inbox-close').click();
await say(studio(true));
await until('a request of another computer is counted', async () => (await at('rail-inbox').first().innerText()).includes('1'));
assert.equal(await at('inbox-dialog').count(), 0);
await at('rail-inbox').first().click();
await until('the computer is named', async () => (await at('inbox-row').innerText()).includes('Studio Mac'));
assert.equal(await at('inbox-open-chat').count(), 0);
await shot('13-other-computer');
await at('inbox-answer').first().click();
assert.deepEqual((await sent()).filter(([, { ask }]) => ask.act === 'reply'), [['studio', { project: 'shop', ask: { act: 'reply', id: 'note:studio', text: 'The desk' } }]]);
await say(studio(false, [{ project: 'shop', id: 'note:studio', act: 'reply' }]));
await until('the answer waits for its computer', async () => (await at('inbox-note').innerText()) === 'Your answer goes out when Studio Mac is back.');
assert.equal(await at('inbox-answer').first().isDisabled(), true);
await shot('14-computer-off');
await say(studio(true, [], 12));
await until('the requests left on the other computer are named', async () => (await at('inbox-more').innerText()) === '12 more requests on Studio Mac. Open Feega there to see them.');
await shot('16-more-there');
await say(studio(true), [studioChat]);
await at('inbox-open-chat').click();
await at('inbox-dialog').waitFor({ state: 'detached' });
await shot('15-far-chat');
await panel.close().catch(() => undefined);
console.log('inbox ok', SHOTS);
process.exit(0);
