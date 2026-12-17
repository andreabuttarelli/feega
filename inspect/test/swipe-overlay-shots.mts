import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../src/host/proposals/proposal.ts';
import { saveProposal } from '../src/host/proposals/proposal-store.ts';
import { AgentEventKind, type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-media/swipe-overlay');
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const PAGE = 'src/routes/+page.svelte';
const OLD_TITLE = 'Plan your launch in an afternoon';
const CARD_RULE = 'border-radius: 8px;\n    background: #f8fafc;';
const ROUNDER = 'border-radius: 24px;\n    background: #f8fafc;';
const IDENTITY = { GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'swipe-shots-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('commit', '-q', '-m', 'first');
execFileSync('git', ['init', '-q', '--bare', join(parent, 'origin.git')]);
git('remote', 'add', 'origin', join(parent, 'origin.git'));

const bin = join(parent, 'bin');
mkdirSync(bin);
writeFileSync(join(bin, 'gh'), '#!/bin/sh\ncase "$1 $2" in\n  "pr create") echo https://github.com/demo/site/pull/7;;\nesac\nexit 0\n');
chmodSync(join(bin, 'gh'), 0o755);
process.env.PATH = `${bin}:${process.env.PATH}`;

const fakeAgent: OpenAgent = async (_launch, deps) => {
  const session: AgentSession = {
    id: 'fake',
    resumed: false,
    images: true,
    send: async () => {
      const page = await deps.files.read(PAGE);
      await deps.files.write(PAGE, page.replace(CARD_RULE, ROUNDER));
      deps.emit({ kind: AgentEventKind.Text, text: 'Rounded the pricing cards from 8px to 24px.' });
      deps.emit({ kind: AgentEventKind.Done, reason: 'end_turn' });
    },
    cancel: async () => undefined,
    answer: () => undefined,
    setMode: async () => undefined,
    setConfig: async () => undefined,
    close: () => undefined
  };

  return session;
};

const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: fakeAgent }, { session: true, runs: true });
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 1000 });
await page.waitForTimeout(SETTLE_MS);
await page.locator('.overlay').waitFor({ state: 'attached' });
const source = readFileSync(join(root, PAGE), 'utf8');
const made = await createVariant(root, { name: 'p1', routes: ['/'] });
await writeOverride(root, made.id, PAGE, source.replace(OLD_TITLE, 'Plan it in minutes'));
await saveProposal(root, { id: 'p1', agent: 'Designer', project: 'site', route: '/', line: 'Shortened the hero title to fit one line', variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: new Date().toISOString() });

await page.waitForTimeout(SETTLE_MS);
await page.screenshot({ path: join(SHOTS, '01-rail-badge.png') });

await panel.pickAt('#card');
await page.waitForTimeout(SETTLE_MS);
await page.getByRole('button', { name: 'Ask agent', exact: true }).first().click();
await page.locator('[data-testid=ai-agent]').click();
await page.locator('[data-testid=ai-agent-option][data-agent=opencode]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
await page.locator('[data-testid=ai-input]').fill('make the cards rounder');
await page.locator('[data-testid=ai-input]').press('Enter');
await page.locator('[data-testid=agent-review][data-status=review]').waitFor({ timeout: 20_000 });
await page.waitForTimeout(SETTLE_MS);
assert.equal(readFileSync(join(root, PAGE), 'utf8').includes(CARD_RULE), true, 'the user file is untouched');
await page.screenshot({ path: join(SHOTS, '02-ai-panel-link.png') });

assert.equal(await page.locator('[data-testid=swipe-badge]').innerText(), '2');
await page.screenshot({ path: join(SHOTS, '03-badge.png'), clip: { x: 0, y: 0, width: 120, height: 480 } });

await page.locator('[data-testid=rail-swipe]').click();
await page.locator('[data-testid=swipe-overlay]').waitFor();
await page.waitForTimeout(3500);
await page.screenshot({ path: join(SHOTS, '04-overlay-proposal.png') });

await page.locator('[data-testid=review-deck]').focus();
await page.keyboard.press('ArrowRight');
await page.keyboard.press('Control+z');
await page.waitForTimeout(500);
await page.locator('[data-testid=review-card].front[data-proposal]').first().waitFor();
const front = await page.locator('[data-testid=review-card].front').getAttribute('data-proposal');
console.log('front card', front);
await page.screenshot({ path: join(SHOTS, '05-overlay-after-undo.png') });

await page.keyboard.press('Escape');
await page.locator('[data-testid=swipe-overlay]').waitFor({ state: 'detached' });
console.log('swipe-overlay shots: ok', SHOTS);
await panel.close();
process.exit(0);
