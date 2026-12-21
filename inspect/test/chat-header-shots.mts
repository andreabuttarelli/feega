import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const MESSAGES = Number(process.env.MESSAGES ?? 7);
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'header-shots-'));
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

const BINARIES = ['opencode', 'grok', 'claude', 'codex'];

for (const [name, theme] of ([['dark', DARK], ['light', LIGHT]] as const).filter(([n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const panel = await openPanel(prepared(), theme, undefined, {
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => BINARIES.some((b) => p === `/bin/${b}`), appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
  });
  const { page } = panel;
  await page.setViewportSize({ width: 900, height: 800 });
  await page.waitForTimeout(800);
  const ready = () => page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 8_000 });

  await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [
    { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }
  ] }, '*'));
  await panel.pickAt('h1');
  await page.waitForTimeout(600);
  await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
  await ready();

  for (let i = 0; i < MESSAGES; i++) {
    await page.locator('[data-testid=ai-input]').fill(`Make heading ${i + 1} smaller and tighten the copy around it`);
    await page.locator('[data-testid=ai-send]').click();
    await page.locator('.agent', { hasText: 'Hello' }).nth(i).waitFor({ timeout: 10_000 });
    await ready();
  }
  await page.locator('[data-testid=ai-thread]').evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
  await page.waitForTimeout(400);
  console.log(name, await page.evaluate(`['ai-agent-chip','ai-history','overlay-close'].map(function (id) { var e = document.querySelector('[data-testid=' + id + ']'); if (!e) { return id + ' missing'; } var s = getComputedStyle(e); return [id, s.backgroundColor, s.backdropFilter, s.height].join(' | '); }).join('\\n')`));
  await page.screenshot({ path: join(SHOTS, `${name}-scrolled-under-header.png`) });
  await page.screenshot({ path: join(SHOTS, `${name}-header-closeup.png`), clip: { x: 0, y: 0, width: 900, height: 120 } });

  await page.locator('[data-testid=ai-agent-chip]').click();
  await page.locator('[data-testid=ai-agent-chip-menu]').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, `${name}-chip-menu.png`) });
  await page.keyboard.press('Escape');

  await page.locator('[data-testid=ai-agent]').click();
  await page.locator('[data-testid=ai-agent-menu]').waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(SHOTS, `${name}-input-provider-menu.png`) });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(SHOTS, `${name}-input-provider.png`), clip: { x: 0, y: 560, width: 900, height: 240 } });
  await panel.close();
}
process.exit(0);
