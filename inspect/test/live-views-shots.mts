import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeFlow, StepKind, type Flow } from '../src/host/flow-record.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/live-views');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 3000;
const WAIT_MS = 8000;
const IDENTITY = { GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'live-views-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
const vcs = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' });
vcs('init', '-q', '-b', 'main');
vcs('add', '-A');
vcs('commit', '-q', '-m', 'first');

const flowOf = (name: string): Flow => ({ name, slug: name.toLowerCase(), start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'Get started'", src: null, rect: null, image: '' }] });

const panel = await openPanel(root, DARK, undefined, undefined, { opensOnFlows: true, session: true, runs: true });
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid=pages-canvas]').waitFor();
await page.waitForTimeout(SETTLE_MS);

const rows = page.locator('[data-testid=flow-row]');
const rowsReach = (count: number) => page.waitForFunction((n) => document.querySelectorAll('[data-testid=flow-row]').length === n, count, { timeout: WAIT_MS });
const frames = () => page.locator('[data-testid=canvas-frame]').count();
await page.screenshot({ path: join(SHOTS, '00-initial.png') });
assert.equal(await rows.count(), 0, 'no flow yet');
const framesBefore = await frames();
await page.screenshot({ path: join(SHOTS, '01-before.png') });

mkdirSync(join(root, '.feega/flows'), { recursive: true });
writeFileSync(join(root, '.feega/flows/signup.json'), serializeFlow(flowOf('Signup')));
await rowsReach(1);
await page.screenshot({ path: join(SHOTS, '02-flow-from-disk.png') });
console.log('flow written on disk: Flows view updated');

const pageSource = '<h1>Pricing</h1>\n';
await panel.applied(
  [
    { path: '.feega/flows/checkout.json', before: null, after: Buffer.from(serializeFlow(flowOf('Checkout'))) },
    { path: 'src/routes/pricing2/+page.svelte', before: null, after: Buffer.from(pageSource) }
  ],
  { agent: 'Designer', summary: 'Add checkout flow and pricing2 page' }
);
await rowsReach(2);
await page.waitForFunction((count) => document.querySelectorAll('[data-testid=canvas-frame]').length > count, framesBefore, { timeout: WAIT_MS });
await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '03-after-apply.png') });
console.log('applied run: page frames', framesBefore, '->', await frames());
await panel.close();
process.exit(0);
