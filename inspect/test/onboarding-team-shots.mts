import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DEFAULT_AGENTS } from '../src/agents/agent-def.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'onb-team-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const team = DEFAULT_AGENTS.map((agent) => ({ ...agent, provider: 'opencode' }));
const panel = await openPanel(prepared(), DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps),
  agents: async () => team
});
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);

await panel.reply({ kind: 'agent-defs', agents: team });
await panel.reply({ kind: 'ai-agents', agents: [{ id: 'opencode', label: 'OpenCode', installed: true }] });
await panel.reply({ kind: 'account', state: 'signed-in', email: 'ada@example.com' });
await panel.reply({ kind: 'onboarding', state: 'pending', mode: 'chat' });
await page.locator('[data-testid=onboarding-chat]').waitFor();
await page.waitForTimeout(9500);
await page.screenshot({ path: join(SHOTS, '1-colleague-intros.png') });

await page.locator('[data-testid=onboarding-continue]').waitFor({ timeout: 10000 });
await page.screenshot({ path: join(SHOTS, '2-continue.png') });
await page.locator('[data-testid=onboarding-continue]').click();
await page.locator('[data-testid=tour]').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, '3-tour-in-editor.png') });

await page.locator('[data-testid=tour]').click();
await page.waitForTimeout(6000);
for (const [at, slug] of ['designer', 'developer', 'seo-geo', 'growth'].entries()) {
  await page.locator(`[data-testid=rail-agent][data-slug=${slug}]`).click();
  await page.waitForTimeout(2000);
  console.log('TASKS', slug, await page.locator('[data-testid=ai-task]').count(), await page.locator('[data-testid=ai-empty]').count());
  if (slug === 'growth' || slug === 'seo-geo') {
    await page.screenshot({ path: join(SHOTS, `${slug === 'growth' ? 4 : 5}-${slug}-chat.png`) });
  }
  void at;
}
await panel.close();
process.exit(0);
