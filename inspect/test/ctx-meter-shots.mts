import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AgentEventKind, type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SETTLE_MS = 2500;
const PAGE = 'src/routes/+page.svelte';
const CARD_RULE = 'border-radius: 8px;\n    background: #f8fafc;';
const ROUNDER = 'border-radius: 24px;\n    background: #f8fafc;';
const IDENTITY = { GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
mkdirSync(SHOTS, { recursive: true });

const root = realpathSync(mkdtempSync(join(tmpdir(), 'agent-run-shots-')));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('commit', '-q', '-m', 'first');

const WORK = 'stallnow';
const USAGE = /usage (\d+)/;
let release: () => void = () => undefined;

const fakeAgent: OpenAgent = async (_launch, deps) => {
  const session: AgentSession = {
    id: 'fake',
    resumed: false,
    images: true,
    send: async (prompt) => {
      const used = USAGE.exec(prompt)?.[1];
      if (used) {
        deps.emit({ kind: AgentEventKind.Usage, used: Number(used), size: 200000 });
      }
      if (prompt.includes(WORK)) {
        await new Promise<void>((resolve) => (release = resolve));
      }
      deps.emit({ kind: AgentEventKind.Text, text: 'ok' });
      deps.emit({ kind: AgentEventKind.Done, reason: 'end_turn' });
    },
    cancel: async () => release(),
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
await panel.pickAt('#card');
await page.waitForTimeout(SETTLE_MS);
await page.locator('[data-testid=ask-agent-pill]').click();
await page.locator('[data-testid=ai-agent]').click();
await page.locator('[data-testid=ai-agent-option][data-agent=opencode]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });

const footer = page.locator('[data-testid=chat-footer]');
const send = async (text: string) => {
  await page.locator('[data-testid=ai-input]').fill(text);
  await page.locator('[data-testid=ai-input]').press('Enter');
};
const shot = (name: string) => footer.locator('xpath=..').screenshot({ path: join(SHOTS, name) });

assert.equal(await page.locator('[data-testid=chat-footer-usage]').getAttribute('data-percent'), '0', 'the meter shows before any usage');
await shot('1-empty.png');

await send(WORK);
await page.locator('[data-testid=chat-footer-dot][data-state=working]').waitFor({ timeout: 15_000 });
assert.equal(await page.locator('[data-testid=agent-review]').count(), 0, 'no banner while working');
await page.locator('[data-testid=chat-footer-stop]').hover();
await page.waitForTimeout(1200);
await shot('2-working-tooltip.png');
await page.screenshot({ path: join(SHOTS, '2-working-full.png') });
await page.locator('[data-testid=chat-footer-stop]').click();
await page.locator('[data-testid=chat-footer-confirm]').waitFor();
await shot('2b-confirm.png');
await page.locator('[data-testid=chat-footer-no]').click();
await page.locator('[data-testid=ai-cancel]').click();
await page.locator('[data-testid=chat-footer-dot][data-state=idle]').waitFor({ timeout: 15_000 });
await shot('3-idle.png');

for (const [name, used] of [['4-ok', 50000], ['5-yellow', 150000], ['6-red', 190000]] as const) {
  await send(`usage ${used}`);
  await page.locator(`[data-testid=chat-footer-usage][data-percent="${Math.round(used / 2000)}"]`).waitFor({ timeout: 15_000 });
  await shot(`${name}.png`);
}
await page.locator('[data-testid=chat-footer-usage]').click();
await page.locator('[data-testid=context-panel]').waitFor();
await page.screenshot({ path: join(SHOTS, '7-popover.png') });
await panel.close();
process.exit(0);
