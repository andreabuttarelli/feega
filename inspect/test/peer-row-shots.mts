import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AgentEventKind, type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const IDENTITY = { GIT_AUTHOR_NAME: 'Demo', GIT_AUTHOR_EMAIL: 'demo@example.com', GIT_COMMITTER_NAME: 'Demo', GIT_COMMITTER_EMAIL: 'demo@example.com' };
mkdirSync(SHOTS, { recursive: true });

const root = realpathSync(mkdtempSync(join(tmpdir(), 'peer-row-shots-')));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, env: { ...process.env, ...IDENTITY }, encoding: 'utf8' });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('commit', '-q', '-m', 'first');

const quietAgent: OpenAgent = async (_launch, deps) => {
  const session: AgentSession = {
    id: 'quiet',
    resumed: false,
    images: false,
    send: async () => {
      deps.emit({ kind: AgentEventKind.Text, text: 'Tightened the hero copy.' });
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

const AGENTS = [
  { slug: 'ui-polisher', name: 'UI Polisher', role: 'Makes the interface tidy', provider: 'opencode', instructions: 'Fix spacing.' },
  { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'gemini', instructions: 'Cut filler.' }
];

const panel = await openPanel(
  root,
  DARK,
  undefined,
  { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode' || p === '/bin/gemini', appName: '', extensions: [] }), open: quietAgent, agents: async () => AGENTS as never }
);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(1200);
await page.evaluate((agents) => window.postMessage({ kind: 'agent-defs', agents }, '*'), AGENTS);
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=ui-polisher]').click();
await page.waitForTimeout(800);
await panel.peer('ui-polisher', 'copy-editor', 'Please tighten the hero copy, it reads long.');
await page.waitForTimeout(800);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await page.waitForTimeout(1200);
await page.screenshot({ path: join(SHOTS, 'peer-collapsed-full.png') });
await page.locator('[data-testid=ai-peer-toggle]').first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: join(SHOTS, 'peer-expanded-full.png') });
await panel.close();
