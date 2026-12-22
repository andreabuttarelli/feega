import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

let balance = 1240;

const upstream = createServer((req, res) => {
  if (req.url === '/api/v1/me/credits') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ balance, buyUrl: 'https://oh.test/app/settings/billing', enabled: true }));
    return;
  }
  res.writeHead(404).end();
});
await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
const BASE = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'credits-shots-'));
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

const panel = await openPanel(prepared(), DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p: string) => p === '/bin/claude', appName: '', extensions: [], feega: true }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps),
  gateway: async () => ({ url: `${BASE}/api/v1/ai`, token: 'jwt-fake' }),
  credits: async () => (await fetch(`${BASE}/api/v1/me/credits`)).json()
} as never);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);
const state = (name: string) => page.screenshot({ path: join(SHOTS, name) });
const refresh = async () => {
  const credits = await (await fetch(`${BASE}/api/v1/me/credits`)).json();
  await page.evaluate((c) => window.postMessage({ kind: 'ai-credits', credits: c }, '*'), credits);
  await page.waitForTimeout(300);
};

await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'claude', instructions: 'Cut filler.' }] }, '*'));
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 10_000 });
await page.locator('[data-testid=ai-agent]').click();
await page.locator('[data-testid=ai-agent-option][data-agent=feega]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 10_000 });

await refresh();
await page.locator('[data-testid=ai-agent]').click();
await page.locator('[data-testid=ai-agent-menu]').waitFor();
await page.waitForTimeout(400);
await state('1-balance-in-menu.png');
await page.keyboard.press('Escape');

balance = 60;
await refresh();
await page.locator('[data-testid=ai-credits-low]').waitFor();
await state('2-low-balance.png');

balance = 0;
await refresh();
await page.locator('[data-testid=ai-input]').fill('Make the heading smaller and tighten the spacing');
await page.locator('[data-testid=ai-send]').click();
await page.locator('[data-testid=ai-block][data-block=out-of-credits]').waitFor();
const kept = await page.locator('[data-testid=ai-input]').inputValue();
console.log('text kept at zero:', kept);
await state('3-out-of-credits.png');

balance = 1000;
await refresh();
await page.locator('[data-testid=ai-block]').waitFor({ state: 'detached' });
console.log('text kept after buying:', await page.locator('[data-testid=ai-input]').inputValue());
await page.locator('[data-testid=ai-send]').click();
await page.locator('.agent', { hasText: 'Hello' }).waitFor({ timeout: 10_000 });
await state('4-after-buying.png');

await panel.close();
upstream.close();
process.exit(0);
