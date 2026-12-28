import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';
import { type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { seedTeam } from '../src/host/agent-files.ts';
import { DARK, openPanel } from './harness.mts';

const PAGE = 'src/routes/+page.svelte';
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SHOTS = process.env.SHOTS_DIR!;
mkdirSync(SHOTS, { recursive: true });

const root = join(realpathSync(mkdtempSync(join(tmpdir(), 'partial-'))), 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');

const before = readFileSync(join(root, PAGE), 'utf8');
const after = before
  .replace("const topics = ['Briefs', 'Timelines', 'Assets'];", "const topics = ['Briefs', 'Timelines', 'Assets'];\nconst cta = 'Start your launch';")
  .replace('Plan your launch in an afternoon', 'Plan it in minutes')
  .replace('>Get started</button>', '>{cta}</button>')
  .replace('© Northwind', '© Northwind 2026');

const made = await createVariant(root, { name: 'Hero', routes: ['/'] });
await writeOverride(root, made.id, PAGE, after);
const lineOf = (text: string) => after.split('\n').findIndex((line) => line.includes(text)) + 1;
await saveProposal(root, { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Sharper hero', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: new Date().toISOString(), parts: [{ file: PAGE, line: lineOf('const cta'), title: 'Name the button text' }, { file: PAGE, line: lineOf('minutes'), title: 'Shorter headline' }, { file: PAGE, line: lineOf('{cta}'), title: 'New button label' }] });

const idleAgent: OpenAgent = async () => ({ id: 'fake', resumed: false, images: true, send: async () => undefined, cancel: async () => undefined, answer: () => undefined, setMode: async () => undefined, setConfig: async () => undefined, close: () => undefined }) as AgentSession;

await seedTeam(root, 'claude');

const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: idleAgent });
const { page } = panel;
process.on('unhandledRejection', (error) => console.log('late', String(error).slice(0, 120)));
page.setDefaultTimeout(40_000);
page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 200)));
await page.setViewportSize({ width: 1440, height: 900 });

const shot = async (name: string) => {
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

await page.locator('[data-testid=swipes-count]').click();
await page.locator('[data-testid=chat-proposal-pick]').click();
await page.locator('[data-testid=proposal-change]').first().waitFor();
await shot('1-changes');
const change = (n: number) => page.locator('[data-testid=proposal-change]').nth(n);
await change(0).locator('[data-testid=proposal-change-remove]').click();
await change(1).locator('[data-testid=proposal-change-comment]').click();
await change(1).locator('[data-testid=proposal-change-note]').fill('Say what the plan is for');
await change(0).scrollIntoViewIfNeeded();
await shot('2-linked-removed');
await page.locator('[data-testid=proposal-changes-apply]').scrollIntoViewIfNeeded();
await shot('3-apply');
await page.locator('[data-testid=proposal-changes-apply]').click();
await page.waitForTimeout(4000);
await shot('4-applied');
const now = readFileSync(join(root, PAGE), 'utf8');
console.log('headline applied', now.includes('Plan it in minutes'), 'cta removed', !now.includes('{cta}') && !now.includes('const cta'), 'footer applied', now.includes('Northwind 2026'));
await panel.close().catch(() => undefined);
process.exit(0);
