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
const STEP_MS = 5000;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'background-shots-'));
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
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(800);
  const ready = () => page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 8_000 });
  const count = () => page.locator('[data-testid=background-count]').first().textContent();

  await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [
    { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }
  ] }, '*'));
  await page.waitForTimeout(600);
  await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
  await ready();

  console.log(name, 'indicators before the turn:', await page.locator('[data-testid=background-indicator]').count());
  await page.screenshot({ path: join(SHOTS, `${name}-0-hidden.png`) });

  await page.locator('[data-testid=ai-input]').fill(`Audit the landing page\nsubagents ${STEP_MS}`);
  await page.locator('[data-testid=ai-send]').click();
  await page.locator('[data-testid=background-indicator]').first().waitFor({ timeout: 10_000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=background-count]')[0]?.textContent === '3', undefined, { timeout: 10_000 });
  console.log(name, 'running:', await count(), 'indicators:', await page.locator('[data-testid=background-indicator]').count());

  await page.locator('[data-testid=background-indicator][data-placement=header]').click();
  await page.locator('[data-testid=background-menu]').waitFor();
  await page.waitForTimeout(2200);
  console.log(name, 'rows:', await page.locator('[data-testid=background-row]').allTextContents());
  await page.screenshot({ path: join(SHOTS, `${name}-1-three-running.png`) });

  await page.waitForFunction(() => document.querySelectorAll('[data-testid=background-count]')[0]?.textContent === '2', undefined, { timeout: STEP_MS + 5_000 });
  await page.waitForTimeout(400);
  console.log(name, 'after one finished:', await count(), await page.locator('[data-testid=background-row]').allTextContents());
  await page.screenshot({ path: join(SHOTS, `${name}-2-one-finished.png`) });

  await page.waitForFunction(() => document.querySelectorAll('[data-testid=background-indicator]').length === 0, undefined, { timeout: STEP_MS + 5_000 });
  await ready();
  await page.waitForTimeout(300);
  console.log(name, 'indicators after the turn:', await page.locator('[data-testid=background-indicator]').count());
  await page.screenshot({ path: join(SHOTS, `${name}-3-all-finished.png`) });
  await panel.close();
}
process.exit(0);
