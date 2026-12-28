import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import type { Bridge } from '../src/host/local-bridge/server.ts';
import { DARK, LIGHT, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const REPORT_MS = 9000;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'non-blocking-shots-'));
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
  let bridge: Bridge | null = null;
  const flags = (chat: string) => (bridge ? [`chat=${chat}`, `bridge=${bridge.host}:${bridge.port}`, `token=${bridge.token}`] : []);
  const panel = await openPanel(
    prepared(),
    theme,
    undefined,
    {
      env: () => ({ path: ['/bin'], home: '/none', exists: (p) => BINARIES.some((b) => p === `/bin/${b}`), appName: '', extensions: [] }),
      open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, ...flags(deps.chat)] }, deps)
    },
    { runs: true }
  );
  bridge = await panel.delegateBridge();
  const { page } = panel;
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.waitForTimeout(800);
  const ready = () => page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 8_000 });
  const send = async (text: string) => {
    await page.locator('[data-testid=ai-input]').fill(text);
    await page.locator('[data-testid=ai-send]').click();
  };

  await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'opencode', instructions: 'Cut filler.' }] }, '*'));
  await page.waitForTimeout(600);
  await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
  await ready();

  await send(`Audit the footer while I keep working\ndelegate Audit+footer|report+${REPORT_MS}`);
  await page.getByText('Started Audit footer in the background').waitFor({ timeout: 15_000 });
  await ready();
  await page.locator('[data-testid=background-indicator]').first().waitFor({ timeout: 10_000 });
  await page.locator('[data-testid=background-indicator][data-placement=chat]').click();
  await page.locator('[data-testid=background-menu]').waitFor();
  console.log(name, 'agent ready while running:', await page.locator('[data-testid=ai-state][aria-label=Ready]').count(), 'rows:', await page.locator('[data-testid=background-row]').allTextContents());
  await page.screenshot({ path: join(SHOTS, `${name}-1-started-agent-free.png`) });
  await page.keyboard.press('Escape');

  await send('hello');
  await page.getByText('Hello', { exact: true }).first().waitFor({ timeout: 10_000 });
  await ready();
  console.log(name, 'answered while the run works, indicators:', await page.locator('[data-testid=background-indicator]').count());
  await page.screenshot({ path: join(SHOTS, `${name}-2-agent-answers-meanwhile.png`) });

  await page.locator('[data-testid=ai-peer]').waitFor({ timeout: REPORT_MS + 15_000 });
  await ready();
  await page.waitForTimeout(500);
  console.log(name, 'result in the parent chat:', (await page.locator('[data-testid=ai-peer]').textContent())?.slice(0, 120), 'indicators:', await page.locator('[data-testid=background-indicator]').count());
  await page.screenshot({ path: join(SHOTS, `${name}-3-result-in-parent.png`) });

  await page.locator('[data-testid=ai-peer-toggle]').click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, `${name}-4-run-chat.png`) });
  await panel.close();
}
process.exit(0);
