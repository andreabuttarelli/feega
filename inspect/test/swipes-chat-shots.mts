import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';
import { AgentEventKind, type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { seedTeam } from '../src/host/agent-files.ts';
import { DARK, openPanel } from './harness.mts';

const PAGE = 'src/routes/+page.svelte';
const OLD_TITLE = 'Plan your launch in an afternoon';
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? '/Users/andreabuttarelli/Documents/feega-videos/redesign/swipes';
const POLL_WAIT_MS = 13_000;
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'swipes-chat-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');

const propose = async (id: string, line: string, route: string, file: string, from: string, to: string) => {
  const made = await createVariant(root, { name: id, routes: [route] });
  await writeOverride(root, made.id, file, readFileSync(join(root, file), 'utf8').replace(from, to));
  await saveProposal(root, { id, agent: 'Designer', project: 'site', route, line, variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: new Date().toISOString() });
};

const idleAgent: OpenAgent = async () => {
  const session: AgentSession = { id: 'fake', resumed: false, images: true, send: async () => void AgentEventKind, cancel: async () => undefined, answer: () => undefined, setMode: async () => undefined, setConfig: async () => undefined, close: () => undefined };

  return session;
};

await seedTeam(root, 'claude');
await propose('p1', 'Shorten the hero title to fit one line', '/', PAGE, OLD_TITLE, 'Plan it in minutes');

const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: idleAgent }, { attach: process.env.LANDING_URL });
const { page } = panel;
page.setDefaultTimeout(30_000);
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('console', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 300)));
await page.setViewportSize({ width: 1440, height: 900 });

await page.locator('[data-testid=chat-proposal]').waitFor({ timeout: 40_000 }).catch(async () => { await page.screenshot({ path: '/private/tmp/claude-501/fail.png' }); console.log('probe', await page.evaluate(() => ({ col: !!document.querySelector('[data-testid=chat-column]'), who: !!document.querySelector('[data-testid=who-working]'), shell: document.querySelector('.shell')?.className, rail: !!document.querySelector('[data-testid=agent-rail]') }))); throw new Error('no card'); });
await page.waitForTimeout(9000);
await page.screenshot({ path: join(SHOTS, '01-card-in-chat.png') });
const clip = (await page.screenshot({ clip: { x: 870, y: 200, width: 440, height: 300 }, type: 'png' })).toString('base64');
await panel.reply({ kind: 'proposal-picture', id: 'p1', side: 'before', png: clip } as never);
await panel.reply({ kind: 'proposal-picture', id: 'p1', side: 'after', reason: 'The app is not running on the computer.' } as never);
await page.waitForTimeout(800);
await page.screenshot({ path: join(SHOTS, '01-card-in-chat.png') });
console.log('card: ok');

await propose('p2', 'Say more on the about page', '/about', 'src/routes/about/+page.svelte', '<h1>About</h1>', '<h1>About us, in one line</h1>');
await propose('p3', 'Name the theme page better', '/theme', 'src/routes/theme/+page.svelte', '<h1>Theme and width</h1>', '<h1>Colours and width</h1>');
await page.waitForTimeout(POLL_WAIT_MS);
await page.locator('[data-testid=swipes-count]').click();
await page.locator('[data-testid=swipe-card]').waitFor();
await page.waitForTimeout(9000);
await page.screenshot({ path: join(SHOTS, '02-deck.png') });
console.log('deck: ok', await page.locator('[data-testid=swipes-progress]').innerText());

await page.locator('[data-testid=swipes-yes]').click();
await page.waitForTimeout(3000);
console.log('after yes:', await page.locator('[data-testid=swipes-progress]').innerText(), readFileSync(join(root, PAGE), 'utf8').includes('Plan it in minutes'));
await page.screenshot({ path: join(SHOTS, '03-after-yes.png') });

await panel.close();
process.exit(0);
